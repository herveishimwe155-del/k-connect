-- Seat booking: a rider plans ahead (today or up to 7 days), picks the half hour their bus leaves the
-- boarding stop, pays, and gets a ticket with a QR code. Bus companies that join hold a number of seats
-- per half hour on a route for K-connect riders; a bus park agent or the driver checks the ticket.
-- No account: the rider keeps the ticket's code and secret on their phone. The phone number used to pay
-- is never stored, only a scrambled code and its last 3 digits (to find a ticket if a rider calls).

create table kconnect.booking_routes (
  ref text primary key,
  seats integer not null check (seats between 1 and 200), -- per direction, per half hour
  enabled boolean not null default true,
  operator text check (length(operator) <= 60),
  updated_at timestamptz not null default now()
);
alter table kconnect.booking_routes enable row level security;

create table kconnect.tickets (
  id bigserial primary key,
  code text not null unique,
  secret_hash text not null,
  pattern_id text not null references kconnect.patterns (id) on delete cascade,
  from_k integer not null,
  to_k integer not null,
  window_start timestamptz not null, -- the bus passes the boarding stop between this and 30 min later
  price_rwf integer not null,
  status text not null check (status in ('pending', 'paid', 'used', 'cancelled', 'expired')),
  pay_mode text not null check (pay_mode in ('test', 'momo', 'airtel')),
  pay_ref text,
  phone_hash text,
  phone_tail text,
  lang text,
  ip_hash text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  used_at timestamptz,
  used_by uuid references kconnect.conductors (id) on delete set null,
  cancelled_at timestamptz
);
alter table kconnect.tickets enable row level security;
create index tickets_window_idx on kconnect.tickets (pattern_id, window_start) where status in ('pending', 'paid', 'used');
create index tickets_created_idx on kconnect.tickets (created_at desc);

insert into kconnect.settings (key, value) values ('payment_mode', '"test"'::jsonb) on conflict (key) do nothing;

-- RURA City of Kigali tariff (April 2026), same table as src/core/fares.ts
create or replace function kconnect.fare_for_meters(p_m double precision) returns integer
language sql immutable set search_path = '' as $$
  select case when k <= 25 then (array[237, 237, 267, 285, 326, 356, 415, 427, 480, 504, 554, 605, 655, 705, 756, 759, 806, 854, 901, 948, 933, 978, 1023, 1067, 1112])[k]
    else round(59.28 * 0.75 * k)::integer end
  from (select greatest(1, round(abs(p_m) / 1000))::integer as k) x;
$$;

-- seats still free for each half hour of a day on one route direction
create or replace function kconnect.seats_left(p_pattern text, p_window timestamptz) returns integer
language sql stable set search_path = '' as $$
  select coalesce((select b.seats from kconnect.booking_routes b join kconnect.patterns p on p.ref = b.ref where p.id = p_pattern and b.enabled), 0)
    - (select count(*)::integer from kconnect.tickets t where t.pattern_id = p_pattern and t.window_start = p_window
        and (t.status in ('paid', 'used') or (t.status = 'pending' and t.created_at > now() - interval '15 minutes')));
$$;

create or replace function kconnect.ticket_json(t kconnect.tickets) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', t.code, 'pattern', t.pattern_id, 'ref', p.ref, 'to', p.headsign, 'fromK', t.from_k, 'toK', t.to_k,
    'window', t.window_start, 'price', t.price_rwf, 'status',
    case when t.status = 'pending' and t.created_at < now() - interval '15 minutes' then 'expired' else t.status end,
    'payMode', t.pay_mode, 'phoneTail', t.phone_tail, 'paidAt', t.paid_at, 'usedAt', t.used_at, 'cancelledAt', t.cancelled_at)
  from kconnect.patterns p where p.id = t.pattern_id;
$$;

-- what a rider can book on a route direction, for one day (Kigali time): free seats per half hour
create or replace function public.kc_booking_options(p_pattern text, p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not exists (select 1 from kconnect.booking_routes b join kconnect.patterns p on p.ref = b.ref where p.id = p_pattern and b.enabled)
    then jsonb_build_object('ok', true, 'bookable', false)
  else jsonb_build_object('ok', true, 'bookable', true,
    'windows', (select coalesce(jsonb_object_agg(to_char(w at time zone 'Africa/Kigali', 'HH24:MI'), kconnect.seats_left(p_pattern, w)), '{}'::jsonb)
      from generate_series((p_day + time '05:00') at time zone 'Africa/Kigali', (p_day + time '22:30') at time zone 'Africa/Kigali', interval '30 minutes') w))
  end;
$$;

-- route numbers that take bookings (the app shows "Book a seat" only on those)
create or replace function public.kc_bookable() returns jsonb
language sql stable security definer set search_path = '' as $
  select coalesce(jsonb_agg(ref order by ref), '[]'::jsonb) from kconnect.booking_routes where enabled;
$;

-- book and pay: in test mode the payment is accepted at once (marked TEST); with a payment company
-- connected the ticket waits (15 minutes) for the rider to confirm on their phone
create or replace function public.kc_book(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pattern text := p ->> 'pattern';
  v_from integer := (p ->> 'fromK')::integer;
  v_to integer := (p ->> 'toK')::integer;
  v_window timestamptz := (p ->> 'window')::timestamptz;
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_pay text := coalesce(p ->> 'pay', 'momo');
  v_mode text := coalesce((select value #>> '{}' from kconnect.settings where key = 'payment_mode'), 'test');
  pat kconnect.patterns%rowtype;
  v_code text;
  v_secret text := kconnect.new_token();
  t kconnect.tickets%rowtype;
begin
  -- many phones share one internet address on mobile networks, so the limit is generous
  if kconnect.too_many_attempts('book', 30, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  -- unpaid tickets give their seat back after 15 minutes; phone codes are forgotten after 30 days
  update kconnect.tickets set status = 'expired' where status = 'pending' and created_at < now() - interval '15 minutes';
  update kconnect.tickets set phone_hash = null where phone_hash is not null and created_at < now() - interval '30 days';
  select * into pat from kconnect.patterns where id = v_pattern;
  if pat.id is null or v_from is null or v_to is null or v_from < 0 or v_to <= v_from or v_to >= coalesce(array_length(pat.stop_dists, 1), 0) then
    return jsonb_build_object('ok', false, 'error', 'bad_trip');
  end if;
  if not exists (select 1 from kconnect.booking_routes b where b.ref = pat.ref and b.enabled) then
    return jsonb_build_object('ok', false, 'error', 'not_bookable');
  end if;
  -- half hours from 05:00 to 22:30, from now (the current half hour) up to 7 days ahead
  if v_window is null or extract(epoch from v_window)::bigint % 1800 <> 0
     or v_window < now() - interval '30 minutes' or v_window > now() + interval '7 days'
     or (v_window at time zone 'Africa/Kigali')::time not between time '05:00' and time '22:30' then
    return jsonb_build_object('ok', false, 'error', 'bad_time');
  end if;
  -- Rwandan mobile numbers: 07x xxx xxxx (or 2507…)
  if v_phone ~ '^2507\d{8}$' then v_phone := substr(v_phone, 4); end if;
  if v_phone !~ '^07[2389]\d{7}$' or v_pay not in ('momo', 'airtel') then
    return jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;
  -- one rider, one seat per bus: the same phone can't take every seat
  if (select count(*) from kconnect.tickets x where x.phone_hash = kconnect.sha256(v_phone) and x.pattern_id = v_pattern and x.window_start = v_window
      and x.status in ('paid', 'pending')) >= 4 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  perform pg_advisory_xact_lock(hashtext(v_pattern || v_window::text));
  if kconnect.seats_left(v_pattern, v_window) <= 0 then
    return jsonb_build_object('ok', false, 'error', 'full');
  end if;
  loop
    v_code := kconnect.new_code();
    exit when not exists (select 1 from kconnect.tickets where code = v_code);
  end loop;
  insert into kconnect.tickets (code, secret_hash, pattern_id, from_k, to_k, window_start, price_rwf, status, pay_mode, paid_at,
    phone_hash, phone_tail, lang, ip_hash)
  values (v_code, kconnect.sha256(v_secret), v_pattern, v_from, v_to, v_window,
    kconnect.fare_for_meters(pat.stop_dists[v_to + 1] - pat.stop_dists[v_from + 1]),
    case when v_mode = 'test' then 'paid' else 'pending' end,
    case when v_mode = 'test' then 'test' else v_pay end,
    case when v_mode = 'test' then now() end,
    kconnect.sha256(v_phone), right(v_phone, 3), left(p ->> 'lang', 5), kconnect.sha256(kconnect.client_ip()))
  returning * into t;
  insert into kconnect.attempts (kind, ip, ok) values ('book', kconnect.client_ip(), false); -- counts towards the hourly limit
  return jsonb_build_object('ok', true, 'secret', v_secret, 'ticket', kconnect.ticket_json(t));
end;
$$;

-- the rider's own ticket (code + secret from their phone)
create or replace function public.kc_ticket(p_code text, p_secret text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('ok', true, 'ticket', kconnect.ticket_json(t)) from kconnect.tickets t
    where t.code = upper(replace(p_code, '-', '')) and t.secret_hash = kconnect.sha256(p_secret)), jsonb_build_object('ok', false, 'error', 'not_found'));
$$;

-- a rider can cancel until 30 minutes before their half hour; a paid seat is refunded
create or replace function public.kc_ticket_cancel(p_code text, p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t kconnect.tickets%rowtype;
begin
  select * into t from kconnect.tickets where code = upper(replace(p_code, '-', '')) and secret_hash = kconnect.sha256(p_secret) for update;
  if t.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if t.status not in ('paid', 'pending') then return jsonb_build_object('ok', false, 'error', 'not_active'); end if;
  if t.window_start < now() + interval '30 minutes' then return jsonb_build_object('ok', false, 'error', 'too_late'); end if;
  update kconnect.tickets set status = 'cancelled', cancelled_at = now() where id = t.id returning * into t;
  return jsonb_build_object('ok', true, 'ticket', kconnect.ticket_json(t), 'refund', t.paid_at is not null);
end;
$$;

-- a bus park agent or driver checks a ticket (scanned QR or typed code) and lets the rider on
create or replace function public.kc_staff_ticket(p_token text, p_code text, p_secret text, p_use boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
  t kconnect.tickets%rowtype;
  v_code text := upper(replace(coalesce(p_code, ''), '-', ''));
begin
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'signed_out'); end if;
  if kconnect.too_many_attempts('ticket', 30, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  select * into t from kconnect.tickets where code = v_code for update;
  -- a typed code alone is enough for staff (the rider shows the ticket); a scanned QR also proves the secret
  if t.id is null or (p_secret is not null and p_secret <> '' and t.secret_hash <> kconnect.sha256(p_secret)) then
    insert into kconnect.attempts (kind, ip, ok) values ('ticket', kconnect.client_ip(), false);
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if p_use then
    if t.status <> 'paid' then
      return jsonb_build_object('ok', false, 'error', 'not_valid', 'ticket', kconnect.ticket_json(t));
    end if;
    -- valid from 30 minutes before its half hour until an hour after it ends
    if now() < t.window_start - interval '30 minutes' or now() > t.window_start + interval '90 minutes' then
      return jsonb_build_object('ok', false, 'error', 'wrong_time', 'ticket', kconnect.ticket_json(t));
    end if;
    update kconnect.tickets set status = 'used', used_at = now(), used_by = a.id where id = t.id returning * into t;
    update kconnect.conductors set last_seen_at = now() where id = a.id;
  end if;
  return jsonb_build_object('ok', true, 'ticket', kconnect.ticket_json(t));
end;
$$;

-- the owner: which routes take bookings, today's and upcoming tickets, and the payment mode
create or replace function public.kc_admin_bookings(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'list' then
    return jsonb_build_object('ok', true,
      'paymentMode', coalesce((select value #>> '{}' from kconnect.settings where key = 'payment_mode'), 'test'),
      'routes', coalesce((select jsonb_agg(jsonb_build_object('ref', b.ref, 'seats', b.seats, 'enabled', b.enabled, 'operator', b.operator) order by b.ref) from kconnect.booking_routes b), '[]'::jsonb),
      'tickets', coalesce((select jsonb_agg(kconnect.ticket_json(t) || jsonb_build_object('created', t.created_at) order by t.window_start, t.created_at)
        from kconnect.tickets t where t.window_start > now() - interval '1 day' and t.status <> 'expired'
          and not (t.status = 'pending' and t.created_at < now() - interval '15 minutes')), '[]'::jsonb),
      'totals', (select jsonb_build_object(
          'today', count(*) filter (where t.paid_at > date_trunc('day', now() at time zone 'Africa/Kigali') at time zone 'Africa/Kigali' and t.status in ('paid', 'used')),
          'todayRwf', coalesce(sum(t.price_rwf) filter (where t.paid_at > date_trunc('day', now() at time zone 'Africa/Kigali') at time zone 'Africa/Kigali' and t.status in ('paid', 'used')), 0),
          'week', count(*) filter (where t.paid_at > now() - interval '7 days' and t.status in ('paid', 'used')),
          'weekRwf', coalesce(sum(t.price_rwf) filter (where t.paid_at > now() - interval '7 days' and t.status in ('paid', 'used')), 0),
          'used', count(*) filter (where t.used_at > now() - interval '7 days'),
          'cancelled', count(*) filter (where t.cancelled_at > now() - interval '7 days'))
        from kconnect.tickets t));
  when 'set_route' then
    if length(coalesce(p_args ->> 'ref', '')) = 0 or not exists (select 1 from kconnect.patterns where ref = p_args ->> 'ref') then
      return jsonb_build_object('ok', false, 'error', 'unknown_route');
    end if;
    if coalesce((p_args ->> 'seats')::integer, 0) = 0 then
      delete from kconnect.booking_routes where ref = p_args ->> 'ref';
    else
      insert into kconnect.booking_routes (ref, seats, enabled, operator)
      values (p_args ->> 'ref', least(greatest((p_args ->> 'seats')::integer, 1), 200), coalesce((p_args ->> 'enabled')::boolean, true), nullif(trim(p_args ->> 'operator'), ''))
      on conflict (ref) do update set seats = excluded.seats, enabled = excluded.enabled, operator = coalesce(excluded.operator, kconnect.booking_routes.operator), updated_at = now();
    end if;
    return jsonb_build_object('ok', true);
  when 'find' then
    -- a rider calls: find their ticket by code, or by the last 3 digits of their phone number today
    return jsonb_build_object('ok', true, 'tickets', coalesce((select jsonb_agg(kconnect.ticket_json(t) || jsonb_build_object('created', t.created_at) order by t.created_at desc)
      from kconnect.tickets t where t.code = upper(replace(p_args ->> 'q', '-', ''))
        or (t.phone_tail = p_args ->> 'q' and t.created_at > now() - interval '2 days')), '[]'::jsonb));
  when 'refund' then
    update kconnect.tickets set status = 'cancelled', cancelled_at = now() where code = upper(replace(p_args ->> 'code', '-', '')) and status in ('paid', 'pending');
    return jsonb_build_object('ok', found);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;

revoke all on function public.kc_bookable(), public.kc_booking_options(text, date), public.kc_book(jsonb), public.kc_ticket(text, text), public.kc_ticket_cancel(text, text),
  public.kc_staff_ticket(text, text, text, boolean), public.kc_admin_bookings(text, text, jsonb) from public;
grant execute on function public.kc_bookable(), public.kc_booking_options(text, date), public.kc_book(jsonb), public.kc_ticket(text, text), public.kc_ticket_cancel(text, text),
  public.kc_staff_ticket(text, text, text, boolean), public.kc_admin_bookings(text, text, jsonb) to anon, authenticated;

-- test clean-up also removes test bookings (phone 0789999999) and routes opened for tests (operator TEST)
create or replace function public.kc_admin_cleanup_tests(p_pass text, p_trips uuid[] default null::uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  t integer := 0;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  update kconnect.conductors set active = false, operator = 'TEST'
    where added_by in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.departures where agent_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.park_status where agent_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.trips where conductor_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.sessions where conductor_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.conductors where operator = 'TEST' and not active and added_by is not null;
  delete from kconnect.conductors where operator = 'TEST' and not active;
  get diagnostics n = row_count;
  if p_trips is not null then
    delete from kconnect.trips where id = any(p_trips) and source in ('passenger', 'feed') and started_at > now() - interval '1 day';
    get diagnostics t = row_count;
  end if;
  delete from kconnect.trips where source = 'feed' and started_at > now() - interval '1 day'
    and plate in (select g.plate from kconnect.gps_devices g where g.operator = 'TEST' and g.plate is not null);
  delete from kconnect.gps_devices where operator = 'TEST';
  delete from kconnect.client_errors where kind = 'test';
  delete from kconnect.tickets where phone_hash = kconnect.sha256('0789999999') or pattern_id in (select p.id from kconnect.patterns p join kconnect.booking_routes b on b.ref = p.ref where b.operator = 'TEST');
  delete from kconnect.booking_routes where operator = 'TEST';
  delete from kconnect.attempts where kind in ('book', 'ticket') and ip = kconnect.client_ip() and at > now() - interval '1 hour';
  delete from kconnect.attempts where kind = 'admin' and not ok and ip = kconnect.client_ip() and at > now() - interval '1 hour';
  return jsonb_build_object('ok', true, 'removed', n, 'tripsRemoved', t);
end;
$$;
