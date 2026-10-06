-- K-connect core schema. Lives in its own schema inside a shared Supabase project:
-- * tables are in schema `kconnect`, which the API does not expose;
-- * riders, conductors and the admin only reach them through the `public.kc_*` functions below;
-- * no Supabase Auth users are created (conductors/passengers get K-connect session tokens),
--   so nothing here touches the host app's users or data.

create schema if not exists kconnect;
revoke all on schema kconnect from public, anon, authenticated;

-- ---------- network (seeded from public/data/network.json) ----------
create table kconnect.patterns (
  id text primary key,
  ref text not null,
  headsign text not null,
  length_m double precision not null,
  lons double precision[] not null,
  lats double precision[] not null,
  cum double precision[] not null, -- cumulative metres, identical to the app's computation
  stop_dists double precision[] not null,
  updated_at timestamptz not null default now()
);

create table kconnect.route_overrides (
  ref text primary key,
  fare_rwf integer check (fare_rwf is null or fare_rwf between 0 and 100000),
  alt_code text check (alt_code is null or length(alt_code) <= 12),
  updated_at timestamptz not null default now()
);

-- ---------- people ----------
create table kconnect.conductors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  phone text check (phone is null or length(phone) <= 30),
  operator text check (operator is null or length(operator) <= 60),
  code_hash text not null unique,
  code_hint text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table kconnect.sessions (
  token_hash text primary key,
  kind text not null check (kind in ('conductor', 'passenger')),
  conductor_id uuid references kconnect.conductors (id) on delete cascade,
  trip_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ip text
);
create index on kconnect.sessions (expires_at);

-- ---------- live data ----------
create table kconnect.trips (
  id uuid primary key default gen_random_uuid(),
  pattern_id text not null references kconnect.patterns (id),
  source text not null check (source in ('conductor', 'passenger', 'feed')),
  conductor_id uuid references kconnect.conductors (id) on delete set null,
  plate text check (plate is null or length(plate) <= 20),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  last_ping_at timestamptz,
  along double precision,
  lat double precision,
  lon double precision,
  speed real,
  off_route boolean not null default false,
  crowding text check (crowding in ('many', 'some', 'full')),
  crowding_at timestamptz,
  riders integer not null default 0
);
create index trips_open_idx on kconnect.trips (last_ping_at) where ended_at is null;

create table kconnect.pings (
  id bigserial primary key,
  trip_id uuid references kconnect.trips (id) on delete cascade,
  source text not null,
  at timestamptz not null default now(),
  lat double precision not null,
  lon double precision not null,
  accuracy real,
  speed real,
  along double precision,
  offset_m real,
  accepted boolean not null
);
create index on kconnect.pings (at);
create index on kconnect.pings (trip_id, at desc);

-- ---------- admin-managed content ----------
create table kconnect.service_alerts (
  id bigserial primary key,
  text_en text not null check (length(text_en) between 1 and 280),
  text_rw text check (length(text_rw) <= 280),
  text_fr text check (length(text_fr) <= 280),
  text_sw text check (length(text_sw) <= 280),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  ends_at timestamptz
);

create table kconnect.settings (
  key text primary key,
  value jsonb not null
);
insert into kconnect.settings (key, value) values ('demo_mode', '"map"');

create table kconnect.attempts (
  id bigserial primary key,
  kind text not null,
  ip text,
  at timestamptz not null default now(),
  ok boolean not null
);
create index on kconnect.attempts (kind, ip, at);

alter table kconnect.patterns enable row level security;
alter table kconnect.route_overrides enable row level security;
alter table kconnect.conductors enable row level security;
alter table kconnect.sessions enable row level security;
alter table kconnect.trips enable row level security;
alter table kconnect.pings enable row level security;
alter table kconnect.service_alerts enable row level security;
alter table kconnect.settings enable row level security;
alter table kconnect.attempts enable row level security;
revoke all on all tables in schema kconnect from public, anon, authenticated;
revoke all on all sequences in schema kconnect from public, anon, authenticated;

-- ---------- helpers ----------
create or replace function kconnect.client_ip() returns text
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), ''),
    current_setting('request.headers', true)::json ->> 'cf-connecting-ip',
    'unknown'
  );
$$;

create or replace function kconnect.sha256(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p, 'sha256'), 'hex');
$$;

create or replace function kconnect.new_token() returns text
language sql volatile set search_path = '' as $$
  select encode(extensions.gen_random_bytes(32), 'hex');
$$;

-- Snap a GPS point to a pattern within [p_min, p_max] metres along it.
-- Same local equirectangular maths as src/core/geo.ts so distances match the app exactly.
-- With p_first_within, prefer the earliest match closer than that (routes that pass a street twice).
create or replace function kconnect.snap(p_pattern text, p_lat double precision, p_lon double precision,
  p_min double precision default 0, p_max double precision default 1e12, p_first_within double precision default null)
returns table (along double precision, offset_m double precision)
language plpgsql stable set search_path = '' as $$
declare
  r record;
  n integer;
  k constant double precision := 6371008.8 * pi() / 180;
  cosl double precision := cos(radians(p_lat));
  px double precision := p_lon * k * cosl;
  py double precision := p_lat * k;
  ax double precision; ay double precision; bx double precision; by_ double precision;
  dx double precision; dy double precision; len2 double precision; t double precision;
  d double precision; a double precision;
  best_d double precision := null;
  best_a double precision := null;
  first_d double precision := null;
  first_a double precision := null;
  run integer := 0; -- 0 = no match yet, 1 = inside the first run of close segments, 2 = run finished
begin
  select p.lons, p.lats, p.cum into r from kconnect.patterns p where p.id = p_pattern;
  if not found then
    return;
  end if;
  n := array_length(r.lons, 1);
  for i in 1 .. n - 1 loop
    continue when r.cum[i + 1] < p_min or r.cum[i] > p_max;
    ax := r.lons[i] * k * cosl; ay := r.lats[i] * k;
    bx := r.lons[i + 1] * k * cosl; by_ := r.lats[i + 1] * k;
    dx := bx - ax; dy := by_ - ay; len2 := dx * dx + dy * dy;
    t := case when len2 = 0 then 0 else greatest(0, least(1, ((px - ax) * dx + (py - ay) * dy) / len2)) end;
    a := r.cum[i] + t * (r.cum[i + 1] - r.cum[i]);
    continue when a < p_min or a > p_max;
    d := sqrt((px - (ax + t * dx)) ^ 2 + (py - (ay + t * dy)) ^ 2);
    if best_d is null or d < best_d then
      best_d := d;
      best_a := a;
    end if;
    -- closest point within the first stretch of segments that pass close to the point
    if p_first_within is not null and run < 2 then
      if d <= p_first_within then
        run := 1;
        if first_d is null or d < first_d then
          first_d := d;
          first_a := a;
        end if;
      elsif run = 1 then
        run := 2;
      end if;
    end if;
  end loop;
  along := coalesce(first_a, best_a);
  offset_m := coalesce(first_d, best_d);
  return next;
end;
$$;

-- Too many recent failures from this IP for this kind of attempt?
create or replace function kconnect.too_many_attempts(p_kind text, p_max integer, p_window interval) returns boolean
language sql stable set search_path = '' as $$
  select count(*) >= p_max from kconnect.attempts
  where kind = p_kind and ip = kconnect.client_ip() and not ok and at > now() - p_window;
$$;

create or replace function kconnect.conductor_from_token(p_token text) returns uuid
language sql stable set search_path = '' as $$
  select s.conductor_id from kconnect.sessions s
  join kconnect.conductors c on c.id = s.conductor_id and c.active
  where s.token_hash = kconnect.sha256(p_token) and s.kind = 'conductor' and s.expires_at > now();
$$;

-- Accept or reject one position for a trip; updates the trip when accepted.
create or replace function kconnect.apply_ping(p_trip uuid, p_lat double precision, p_lon double precision,
  p_accuracy real, p_speed real, p_source text)
returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  tr kconnect.trips%rowtype;
  s_along double precision;
  s_off double precision;
  elapsed double precision;
  tol double precision := greatest(70, least(150, coalesce(p_accuracy, 30) * 1.5));
  implied double precision;
begin
  select * into tr from kconnect.trips where id = p_trip for update;
  if not found or tr.ended_at is not null then
    return jsonb_build_object('ok', false, 'error', 'trip_ended');
  end if;
  if p_lat not between -2.3 and -1.6 or p_lon not between 29.8 and 30.5 then
    return jsonb_build_object('ok', false, 'error', 'outside_kigali');
  end if;
  if tr.last_ping_at is not null and now() - tr.last_ping_at < interval '2 seconds' then
    return jsonb_build_object('ok', false, 'error', 'too_fast');
  end if;
  elapsed := extract(epoch from now() - coalesce(tr.last_ping_at, now() - interval '1 hour'));
  -- search near the last known position first (handles routes that pass the same road twice)
  if tr.along is not null then
    select sn.along, sn.offset_m into s_along, s_off
    from kconnect.snap(tr.pattern_id, p_lat, p_lon, tr.along - 200, tr.along + greatest(1500, elapsed * 25)) sn;
  end if;
  if s_along is null or s_off > tol then
    select sn.along, sn.offset_m into s_along, s_off from kconnect.snap(tr.pattern_id, p_lat, p_lon, 0, 1e12, tol) sn;
  end if;
  implied := case when tr.along is null or s_along is null or elapsed <= 0 then 0 else abs(s_along - tr.along) / elapsed end;
  insert into kconnect.pings (trip_id, source, lat, lon, accuracy, speed, along, offset_m, accepted)
  values (p_trip, p_source, p_lat, p_lon, p_accuracy, p_speed, s_along, s_off, coalesce(s_off <= tol and implied < 40, false));
  if s_along is null or s_off > tol then
    update kconnect.trips set off_route = true, last_ping_at = now() where id = p_trip;
    return jsonb_build_object('ok', true, 'offRoute', true, 'offset', round(coalesce(s_off, 0)));
  end if;
  if implied >= 40 then -- > 144 km/h: GPS glitch
    return jsonb_build_object('ok', false, 'error', 'implausible_jump');
  end if;
  update kconnect.trips set
    along = s_along, lat = p_lat, lon = p_lon, off_route = false, last_ping_at = now(),
    speed = case
      when p_speed is not null and p_speed >= 0 then p_speed
      when tr.along is not null and elapsed between 1 and 120 then greatest(0, (s_along - tr.along) / elapsed)
      else null end
  where id = p_trip;
  return jsonb_build_object('ok', true, 'offRoute', false, 'along', round(s_along::numeric, 1));
end;
$$;

-- ---------- public API: riders ----------
create or replace function public.kc_live() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    't', (extract(epoch from now()) * 1000)::bigint,
    'v', coalesce(jsonb_agg(jsonb_build_array(
      t.id, t.pattern_id, round(t.along::numeric, 1), round(coalesce(t.speed, 0)::numeric, 1),
      (extract(epoch from t.last_ping_at) * 1000)::bigint, t.source,
      case when t.crowding_at > now() - interval '20 minutes' then t.crowding end,
      t.riders, t.plate
    )), '[]'::jsonb))
  from kconnect.trips t
  where t.ended_at is null and t.along is not null and not t.off_route
    and t.last_ping_at > now() - interval '2 minutes';
$$;

create or replace function public.kc_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'demoMode', (select value from kconnect.settings where key = 'demo_mode'),
    'alerts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'en', a.text_en, 'rw', a.text_rw, 'fr', a.text_fr, 'sw', a.text_sw) order by a.created_at desc)
      from kconnect.service_alerts a where a.active and (a.ends_at is null or a.ends_at > now())), '[]'::jsonb),
    'routes', coalesce((select jsonb_object_agg(o.ref, jsonb_build_object('fare', o.fare_rwf, 'altCode', o.alt_code)) from kconnect.route_overrides o), '{}'::jsonb)
  );
$$;

-- ---------- public API: conductors ----------
create or replace function public.kc_conductor_login(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c kconnect.conductors%rowtype;
  tok text;
  matched boolean;
begin
  if kconnect.too_many_attempts('conductor_login', 10, interval '15 minutes') then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  select * into c from kconnect.conductors
  where code_hash = kconnect.sha256(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))) and active;
  matched := found;
  insert into kconnect.attempts (kind, ip, ok) values ('conductor_login', kconnect.client_ip(), matched);
  if not matched then
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  tok := kconnect.new_token();
  insert into kconnect.sessions (token_hash, kind, conductor_id, expires_at, ip)
  values (kconnect.sha256(tok), 'conductor', c.id, now() + interval '180 days', kconnect.client_ip());
  update kconnect.conductors set last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'token', tok, 'name', c.name);
end;
$$;

create or replace function public.kc_conductor_me(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cid uuid := kconnect.conductor_from_token(p_token);
  c kconnect.conductors%rowtype;
  tr kconnect.trips%rowtype;
begin
  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select * into c from kconnect.conductors where id = cid;
  select * into tr from kconnect.trips where conductor_id = cid and ended_at is null order by started_at desc limit 1;
  return jsonb_build_object('ok', true, 'name', c.name,
    'trip', case when tr.id is null then null else jsonb_build_object('id', tr.id, 'pattern', tr.pattern_id, 'plate', tr.plate, 'crowding', tr.crowding) end);
end;
$$;

create or replace function public.kc_trip_start(p_token text, p_pattern text, p_plate text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  cid uuid := kconnect.conductor_from_token(p_token);
  tid uuid;
begin
  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if not exists (select 1 from kconnect.patterns where id = p_pattern) then
    return jsonb_build_object('ok', false, 'error', 'unknown_route');
  end if;
  update kconnect.trips set ended_at = now() where conductor_id = cid and ended_at is null;
  insert into kconnect.trips (pattern_id, source, conductor_id, plate)
  values (p_pattern, 'conductor', cid, nullif(upper(trim(left(coalesce(p_plate, ''), 20))), ''))
  returning id into tid;
  update kconnect.conductors set last_seen_at = now() where id = cid;
  return jsonb_build_object('ok', true, 'tripId', tid);
end;
$$;

create or replace function public.kc_trip_report(p_token text, p_trip uuid, p_lat double precision, p_lon double precision,
  p_accuracy real default null, p_speed real default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  cid uuid := kconnect.conductor_from_token(p_token);
begin
  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if not exists (select 1 from kconnect.trips where id = p_trip and conductor_id = cid) then
    return jsonb_build_object('ok', false, 'error', 'not_your_trip');
  end if;
  return kconnect.apply_ping(p_trip, p_lat, p_lon, p_accuracy, p_speed, 'conductor');
end;
$$;

create or replace function public.kc_trip_crowding(p_token text, p_trip uuid, p_level text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  cid uuid := kconnect.conductor_from_token(p_token);
begin
  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if p_level not in ('many', 'some', 'full') then
    return jsonb_build_object('ok', false, 'error', 'bad_level');
  end if;
  update kconnect.trips set crowding = p_level, crowding_at = now()
  where id = p_trip and conductor_id = cid and ended_at is null;
  return jsonb_build_object('ok', found);
end;
$$;

create or replace function public.kc_trip_end(p_token text, p_trip uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  cid uuid := kconnect.conductor_from_token(p_token);
begin
  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  update kconnect.trips set ended_at = now() where id = p_trip and conductor_id = cid and ended_at is null;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- public API: admin (passcode protected) ----------
create or replace function kconnect.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea := extensions.gen_random_bytes(8);
  acc text := '';
begin
  for i in 0 .. 7 loop
    acc := acc || substr(alphabet, 1 + (get_byte(b, i) % length(alphabet)), 1);
  end loop;
  return acc;
end;
$$;

create or replace function public.kc_admin(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  pass_ok boolean;
  code text;
  rid uuid;
  res jsonb;
begin
  if kconnect.too_many_attempts('admin', 8, interval '30 minutes') then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  select extensions.crypt(coalesce(p_pass, ''), value #>> '{}') = value #>> '{}' into pass_ok
  from kconnect.settings where key = 'admin_hash';
  if not coalesce(pass_ok, false) then
    insert into kconnect.attempts (kind, ip, ok) values ('admin', kconnect.client_ip(), false);
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;

  case p_action
  when 'check' then
    res := jsonb_build_object('ok', true);

  when 'overview' then
    res := jsonb_build_object('ok', true,
      'trips', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'pattern', t.pattern_id, 'source', t.source,
          'plate', t.plate, 'conductor', c.name, 'lastPing', t.last_ping_at, 'started', t.started_at, 'offRoute', t.off_route,
          'crowding', t.crowding, 'riders', t.riders) order by t.started_at desc)
        from kconnect.trips t left join kconnect.conductors c on c.id = t.conductor_id
        where t.ended_at is null and t.last_ping_at > now() - interval '30 minutes'), '[]'::jsonb),
      'conductors', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'operator', c.operator,
          'hint', c.code_hint, 'active', c.active, 'lastSeen', c.last_seen_at) order by c.created_at desc)
        from kconnect.conductors c), '[]'::jsonb),
      'alerts', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from kconnect.service_alerts a where a.active), '[]'::jsonb),
      'routes', coalesce((select jsonb_object_agg(o.ref, jsonb_build_object('fare', o.fare_rwf, 'altCode', o.alt_code)) from kconnect.route_overrides o), '{}'::jsonb),
      'demoMode', (select value from kconnect.settings where key = 'demo_mode'),
      'stats', jsonb_build_object(
        'pingsToday', (select count(*) from kconnect.pings where at > date_trunc('day', now() at time zone 'Africa/Kigali') at time zone 'Africa/Kigali'),
        'tripsToday', (select count(*) from kconnect.trips where started_at > date_trunc('day', now() at time zone 'Africa/Kigali') at time zone 'Africa/Kigali')));

  when 'add_conductor' then
    code := kconnect.new_code();
    insert into kconnect.conductors (name, phone, operator, code_hash, code_hint)
    values (trim(p_args ->> 'name'), nullif(trim(p_args ->> 'phone'), ''), nullif(trim(p_args ->> 'operator'), ''), kconnect.sha256(code), right(code, 2))
    returning id into rid;
    res := jsonb_build_object('ok', true, 'id', rid, 'code', left(code, 4) || '-' || right(code, 4));

  when 'reset_code' then
    code := kconnect.new_code();
    update kconnect.conductors set code_hash = kconnect.sha256(code), code_hint = right(code, 2) where id = (p_args ->> 'id')::uuid;
    pass_ok := found;
    delete from kconnect.sessions where conductor_id = (p_args ->> 'id')::uuid;
    res := jsonb_build_object('ok', pass_ok, 'code', left(code, 4) || '-' || right(code, 4));

  when 'set_conductor_active' then
    update kconnect.conductors set active = (p_args ->> 'active')::boolean where id = (p_args ->> 'id')::uuid;
    if not (p_args ->> 'active')::boolean then
      delete from kconnect.sessions where conductor_id = (p_args ->> 'id')::uuid;
      update kconnect.trips set ended_at = now() where conductor_id = (p_args ->> 'id')::uuid and ended_at is null;
    end if;
    res := jsonb_build_object('ok', true);

  when 'end_trip' then
    update kconnect.trips set ended_at = now() where id = (p_args ->> 'id')::uuid and ended_at is null;
    res := jsonb_build_object('ok', true);

  when 'set_route' then
    insert into kconnect.route_overrides (ref, fare_rwf, alt_code, updated_at)
    values (p_args ->> 'ref', nullif(p_args ->> 'fare', '')::integer, nullif(trim(p_args ->> 'altCode'), ''), now())
    on conflict (ref) do update set fare_rwf = excluded.fare_rwf, alt_code = excluded.alt_code, updated_at = now();
    res := jsonb_build_object('ok', true);

  when 'add_alert' then
    insert into kconnect.service_alerts (text_en, text_rw, text_fr, text_sw, ends_at)
    values (trim(p_args ->> 'en'), nullif(trim(p_args ->> 'rw'), ''), nullif(trim(p_args ->> 'fr'), ''), nullif(trim(p_args ->> 'sw'), ''),
      nullif(p_args ->> 'endsAt', '')::timestamptz);
    res := jsonb_build_object('ok', true);

  when 'end_alert' then
    update kconnect.service_alerts set active = false where id = (p_args ->> 'id')::bigint;
    res := jsonb_build_object('ok', true);

  when 'set_demo_mode' then
    if (p_args ->> 'mode') not in ('off', 'map', 'showcase') then
      return jsonb_build_object('ok', false, 'error', 'bad_mode');
    end if;
    update kconnect.settings set value = to_jsonb(p_args ->> 'mode') where key = 'demo_mode';
    res := jsonb_build_object('ok', true);

  else
    res := jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
  return res;
end;
$$;

-- Only the kc_* API is callable from outside; internal helpers are not.
revoke all on all functions in schema kconnect from public, anon, authenticated;
revoke all on function public.kc_live(), public.kc_config(), public.kc_conductor_login(text), public.kc_conductor_me(text),
  public.kc_trip_start(text, text, text), public.kc_trip_report(text, uuid, double precision, double precision, real, real),
  public.kc_trip_crowding(text, uuid, text), public.kc_trip_end(text, uuid), public.kc_admin(text, text, jsonb) from public;
grant execute on function public.kc_live(), public.kc_config(), public.kc_conductor_login(text), public.kc_conductor_me(text),
  public.kc_trip_start(text, text, text), public.kc_trip_report(text, uuid, double precision, double precision, real, real),
  public.kc_trip_crowding(text, uuid, text), public.kc_trip_end(text, uuid), public.kc_admin(text, text, jsonb) to anon, authenticated;
