-- phone numbers written the international way (+250 7…) become 07… before checking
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
  if v_phone ~ '^2507\d{8}$' then v_phone := '0' || substr(v_phone, 4); end if;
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
