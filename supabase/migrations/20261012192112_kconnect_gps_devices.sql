-- GPS trackers fitted in buses. A tracker (or a tracking server such as Traccar, or the Traccar Client
-- phone app) sends positions to the kc-gps edge function, which calls kconnect.gps_ingest. The bus is
-- registered by the owner with its route; K-connect finds the direction from the way the bus moves,
-- follows it as a LIVE bus with the same checks as drivers' phones, and ends the trip at the last stop.

create table kconnect.gps_devices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 80),
  unique_id text check (length(unique_id) between 1 and 64),
  token text not null unique,
  plate text check (length(plate) <= 20),
  route_ref text check (length(route_ref) <= 10),
  operator text check (length(operator) <= 60),
  active boolean not null default true,
  last_at timestamptz,
  last_lat double precision,
  last_lon double precision,
  last_speed real,
  last_note text,
  trip_id uuid references kconnect.trips(id) on delete set null,
  cand jsonb not null default '{}'::jsonb
);
create unique index gps_devices_unique_idx on kconnect.gps_devices (unique_id) where unique_id is not null;
alter table kconnect.gps_devices enable row level security;

-- one shared key for a tracking server that forwards every bus's positions (devices told apart by their ID)
insert into kconnect.settings (key, value)
values ('gps_fleet_key', to_jsonb(encode(extensions.gen_random_bytes(18), 'hex')))
on conflict (key) do nothing;

create or replace function kconnect.gps_ingest(
  p_key text, p_unique text, p_lat double precision, p_lon double precision,
  p_speed real default null, p_heading real default null, p_accuracy real default null, p_fix timestamptz default null
) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  d kconnect.gps_devices%rowtype;
  tr kconnect.trips%rowtype;
  r jsonb;
  pat record;
  s record;
  prev double precision;
  best_pat text;
  best_gain double precision := 0;
  new_cand jsonb := '{}'::jsonb;
  plen double precision;
  new_trip uuid;
begin
  select * into d from kconnect.gps_devices where token = p_key;
  if not found then
    -- a tracking server forwarding many buses: the fleet key plus the tracker's own ID
    if p_unique is null or p_key is distinct from (select value #>> '{}' from kconnect.settings where key = 'gps_fleet_key') then
      return jsonb_build_object('ok', false, 'error', 'forbidden');
    end if;
    select * into d from kconnect.gps_devices where unique_id = p_unique;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'unknown_device');
    end if;
  elsif d.unique_id is not null and p_unique is not null and p_unique <> d.unique_id then
    return jsonb_build_object('ok', false, 'error', 'wrong_device');
  end if;
  if not d.active then
    return jsonb_build_object('ok', true, 'ignored', 'switched_off');
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    return jsonb_build_object('ok', false, 'error', 'bad_position');
  end if;
  -- positions stored while the tracker had no signal are too old to show
  if p_fix is not null and p_fix < now() - interval '3 minutes' then
    update kconnect.gps_devices set last_note = 'old position ignored' where id = d.id;
    return jsonb_build_object('ok', true, 'ignored', 'old_fix');
  end if;
  update kconnect.gps_devices set last_at = now(), last_lat = p_lat, last_lon = p_lon, last_speed = p_speed where id = d.id;
  if p_lat not between -2.3 and -1.6 or p_lon not between 29.8 and 30.5 then
    update kconnect.gps_devices set last_note = 'outside Kigali' where id = d.id;
    return jsonb_build_object('ok', true, 'ignored', 'outside_kigali');
  end if;

  -- already following this bus on a trip
  if d.trip_id is not null then
    select * into tr from kconnect.trips where id = d.trip_id;
    if found and tr.ended_at is null then
      r := kconnect.apply_ping(tr.id, p_lat, p_lon, p_accuracy, p_speed, 'feed');
      select length_m into plen from kconnect.patterns where id = tr.pattern_id;
      -- reached the last stop: this trip is over; the next movement starts the next one
      if (r ->> 'along') is not null and (r ->> 'along')::double precision >= plen - 80 then
        update kconnect.trips set ended_at = now() where id = tr.id;
        update kconnect.gps_devices set trip_id = null, cand = '{}'::jsonb, last_note = 'trip ended at the last stop' where id = d.id;
        return r || jsonb_build_object('ended', true);
      end if;
      -- off the route for 3 minutes: the bus changed route or turned back; look for the direction again
      select * into tr from kconnect.trips where id = d.trip_id;
      if tr.off_route and coalesce(tr.fix_at, tr.started_at) < now() - interval '3 minutes' then
        update kconnect.trips set ended_at = now() where id = tr.id;
        update kconnect.gps_devices set trip_id = null, cand = '{}'::jsonb, last_note = 'left the route' where id = d.id;
        return r || jsonb_build_object('ended', true);
      end if;
      update kconnect.gps_devices set last_note = case when (r ->> 'offRoute')::boolean then 'off the route' else 'on its route' end where id = d.id;
      return r;
    end if;
    update kconnect.gps_devices set trip_id = null, cand = '{}'::jsonb where id = d.id;
  end if;

  if d.route_ref is null then
    update kconnect.gps_devices set last_note = 'no route chosen' where id = d.id;
    return jsonb_build_object('ok', true, 'waiting', 'no_route');
  end if;

  -- which direction of its route is the bus moving forward along?
  for pat in select p.id, p.length_m from kconnect.patterns p where p.ref = d.route_ref loop
    select * into s from kconnect.snap(pat.id, p_lat, p_lon, 0, 1e12, 70);
    continue when s.along is null or s.offset_m > 70;
    new_cand := new_cand || jsonb_build_object(pat.id, s.along);
    prev := (d.cand ->> pat.id)::double precision;
    if prev is not null and s.along - prev >= 25 and s.along - prev < 3000 and s.along < pat.length_m - 80 and s.along - prev > best_gain then
      best_gain := s.along - prev;
      best_pat := pat.id;
    end if;
  end loop;
  if best_pat is null then
    update kconnect.gps_devices set cand = new_cand,
      last_note = case when new_cand = '{}'::jsonb then 'not on its route' else 'waiting to see which way it goes' end
    where id = d.id;
    return jsonb_build_object('ok', true, 'waiting', case when new_cand = '{}'::jsonb then 'off_route' else 'direction' end);
  end if;

  insert into kconnect.trips (pattern_id, source, plate) values (best_pat, 'feed', d.plate) returning id into new_trip;
  r := kconnect.apply_ping(new_trip, p_lat, p_lon, p_accuracy, p_speed, 'feed');
  update kconnect.gps_devices set trip_id = new_trip, cand = '{}'::jsonb, last_note = 'on its route' where id = d.id;
  return r || jsonb_build_object('started', best_pat);
end;
$$;
revoke all on function kconnect.gps_ingest(text, text, double precision, double precision, real, real, real, timestamptz) from public, anon, authenticated;

-- the owner registers trackers and sees what each one is doing
create or replace function public.kc_admin_gps(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
  v_token text := encode(extensions.gen_random_bytes(18), 'hex');
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'list' then
    return jsonb_build_object('ok', true,
      'fleetKey', (select value #>> '{}' from kconnect.settings where key = 'gps_fleet_key'),
      'devices', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'uniqueId', g.unique_id, 'token', g.token, 'plate', g.plate, 'route', g.route_ref,
        'operator', g.operator, 'active', g.active, 'lastAt', g.last_at, 'lastLat', g.last_lat, 'lastLon', g.last_lon,
        'lastSpeed', g.last_speed, 'note', g.last_note,
        'trip', (select jsonb_build_object('pattern', t.pattern_id, 'along', round(t.along::numeric), 'offRoute', t.off_route, 'lastPing', t.last_ping_at)
                 from kconnect.trips t where t.id = g.trip_id and t.ended_at is null)) order by g.created_at)
        from kconnect.gps_devices g), '[]'::jsonb));
  when 'add' then
    if length(btrim(coalesce(p_args ->> 'name', ''))) = 0 then
      return jsonb_build_object('ok', false, 'error', 'name_required');
    end if;
    if nullif(btrim(p_args ->> 'uniqueId'), '') is not null and exists (select 1 from kconnect.gps_devices where unique_id = btrim(p_args ->> 'uniqueId')) then
      return jsonb_build_object('ok', false, 'error', 'id_taken');
    end if;
    insert into kconnect.gps_devices (name, unique_id, token, plate, route_ref, operator)
    values (left(btrim(p_args ->> 'name'), 80), nullif(left(btrim(p_args ->> 'uniqueId'), 64), ''), v_token,
      nullif(upper(left(btrim(p_args ->> 'plate'), 20)), ''), nullif(btrim(p_args ->> 'route'), ''), nullif(left(btrim(p_args ->> 'operator'), 60), ''))
    returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id, 'token', v_token);
  when 'set' then
    v_id := (p_args ->> 'id')::uuid;
    -- a new route (or switching off) ends the current trip; the next movement starts a fresh one
    if p_args ? 'route' or (p_args ? 'active' and not (p_args ->> 'active')::boolean) then
      update kconnect.trips set ended_at = now() where id = (select trip_id from kconnect.gps_devices where id = v_id) and ended_at is null;
      update kconnect.gps_devices set trip_id = null, cand = '{}'::jsonb where id = v_id;
    end if;
    update kconnect.gps_devices set
      name = case when p_args ? 'name' and length(btrim(p_args ->> 'name')) > 0 then left(btrim(p_args ->> 'name'), 80) else name end,
      unique_id = case when p_args ? 'uniqueId' then nullif(left(btrim(p_args ->> 'uniqueId'), 64), '') else unique_id end,
      plate = case when p_args ? 'plate' then nullif(upper(left(btrim(p_args ->> 'plate'), 20)), '') else plate end,
      route_ref = case when p_args ? 'route' then nullif(btrim(p_args ->> 'route'), '') else route_ref end,
      operator = case when p_args ? 'operator' then nullif(left(btrim(p_args ->> 'operator'), 60), '') else operator end,
      active = case when p_args ? 'active' then (p_args ->> 'active')::boolean else active end
    where id = v_id;
    return jsonb_build_object('ok', true);
  when 'new_link' then
    update kconnect.gps_devices set token = v_token where id = (p_args ->> 'id')::uuid;
    return jsonb_build_object('ok', true, 'token', v_token);
  when 'delete' then
    update kconnect.trips set ended_at = now() where id = (select trip_id from kconnect.gps_devices where id = (p_args ->> 'id')::uuid) and ended_at is null;
    delete from kconnect.gps_devices where id = (p_args ->> 'id')::uuid;
    return jsonb_build_object('ok', true);
  when 'new_fleet_key' then
    update kconnect.settings set value = to_jsonb(v_token) where key = 'gps_fleet_key';
    return jsonb_build_object('ok', true, 'fleetKey', v_token);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;
revoke all on function public.kc_admin_gps(text, text, jsonb) from public;
grant execute on function public.kc_admin_gps(text, text, jsonb) to anon, authenticated;

-- a bus park departure is replaced by the live bus once its driver's phone OR its tracker shares it
create or replace function public.kc_live() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    't', (extract(epoch from now()) * 1000)::bigint,
    'v', coalesce((
      select jsonb_agg(jsonb_build_array(
        t.id, t.pattern_id, round(t.along::numeric, 1), round(coalesce(t.speed, 0)::numeric, 1),
        (extract(epoch from t.last_ping_at) * 1000)::bigint, t.source,
        case when t.crowding_at > now() - interval '20 minutes' then t.crowding end,
        kconnect.riders_on(t.id), t.plate))
      from kconnect.trips t
      where t.ended_at is null and t.along is not null and not t.off_route
        and t.last_ping_at > now() - interval '2 minutes'
        and (t.source <> 'passenger' or kconnect.riders_on(t.id) > 0)), '[]'::jsonb)
    || coalesce((
      select jsonb_agg(jsonb_build_array(
        'dep-' || d.id, d.pattern_id, 0, 0, (extract(epoch from d.departed_at) * 1000)::bigint, 'agent', d.crowding, 0, d.plate))
      from kconnect.departures d
      where not d.cancelled and d.departed_at > now() - interval '4 hours' and d.ends_at > now()
        and not exists (select 1 from kconnect.trips t where d.plate is not null and t.plate = d.plate and t.source in ('conductor', 'feed')
          and t.ended_at is null and t.last_ping_at > now() - interval '2 minutes' and t.started_at > d.departed_at - interval '30 minutes')), '[]'::jsonb));
$$;

-- test clean-up also removes test trackers (operator TEST) and their trips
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
  delete from kconnect.trips where id in (select trip_id from kconnect.gps_devices where operator = 'TEST');
  delete from kconnect.gps_devices where operator = 'TEST';
  delete from kconnect.attempts where kind = 'admin' and not ok and ip = kconnect.client_ip() and at > now() - interval '1 hour';
  return jsonb_build_object('ok', true, 'removed', n, 'tripsRemoved', t);
end;
$$;
