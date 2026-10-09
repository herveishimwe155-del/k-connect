-- Drivers and bus agents replace conductors (Oct 2026).
-- The people table keeps its old name (kconnect.conductors) but now holds both roles:
--   driver: shares the bus position hands-free (taps Start trip at the bus park, phone in a holder)
--   agent:  works at one bus park; records departures, keeps the park board, signs up drivers

alter table kconnect.conductors add column if not exists role text not null default 'driver' check (role in ('driver', 'agent'));
alter table kconnect.conductors add column if not exists park_id text;
alter table kconnect.conductors add column if not exists added_by uuid references kconnect.conductors (id) on delete set null;
create index if not exists conductors_added_by_idx on kconnect.conductors (added_by);

-- buses an agent saw leave the park; riders see them as ESTIMATED buses (position from the usual speed)
create table kconnect.departures (
  id bigserial primary key,
  park_id text not null,
  pattern_id text not null references kconnect.patterns (id),
  plate text check (plate is null or length(plate) <= 20),
  crowding text check (crowding in ('many', 'some', 'full')),
  agent_id uuid references kconnect.conductors (id) on delete set null,
  departed_at timestamptz not null default now(),
  ends_at timestamptz not null,
  cancelled boolean not null default false
);
alter table kconnect.departures enable row level security;
create index departures_recent_idx on kconnect.departures (departed_at desc);
create index departures_agent_idx on kconnect.departures (agent_id);
create index departures_pattern_idx on kconnect.departures (pattern_id);

-- the bus park board, kept by agents: buses waiting per route and when the next one leaves
create table kconnect.park_status (
  park_id text not null,
  pattern_id text not null references kconnect.patterns (id),
  waiting integer not null default 0 check (waiting between 0 and 50),
  next_at timestamptz,
  agent_id uuid references kconnect.conductors (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (park_id, pattern_id)
);
alter table kconnect.park_status enable row level security;
create index park_status_pattern_idx on kconnect.park_status (pattern_id);
create index park_status_agent_idx on kconnect.park_status (agent_id);

insert into kconnect.settings (key, value) values ('agents_add_drivers', 'true') on conflict (key) do nothing;

/** The signed-in person behind a token, with their role (null when signed out or disabled). */
create or replace function kconnect.person(p_token text) returns kconnect.conductors
language sql stable set search_path = '' as $$
  select c.* from kconnect.conductors c where c.id = kconnect.conductor_from_token(p_token) and c.active;
$$;

/** When a bus that left now should reach the end of its route (usual speed ~16 km/h + 20 s per stop + 5 min). */
create or replace function kconnect.trip_ends_at(p_pattern text, p_from timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select p_from + make_interval(secs => p.length_m / 4.5 + coalesce(array_length(p.stop_dists, 1), 10) * 20 + 300)
  from kconnect.patterns p where p.id = p_pattern;
$$;

-- ---------- sign in: tell the app who this is ----------
create or replace function public.kc_conductor_login(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  return jsonb_build_object('ok', true, 'token', tok, 'name', c.name, 'role', c.role, 'park', c.park_id);
end;
$$;

create or replace function public.kc_conductor_me(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c kconnect.conductors%rowtype := kconnect.person(p_token);
  tr kconnect.trips%rowtype;
  t0 timestamptz := (now() at time zone 'Africa/Kigali')::date::timestamp at time zone 'Africa/Kigali';
begin
  if c.id is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select * into tr from kconnect.trips where conductor_id = c.id and ended_at is null order by started_at desc limit 1;
  return jsonb_build_object('ok', true, 'name', c.name, 'role', c.role, 'park', c.park_id,
    'trip', case when tr.id is null then null else jsonb_build_object('id', tr.id, 'pattern', tr.pattern_id, 'plate', tr.plate, 'crowding', tr.crowding) end,
    'today', jsonb_build_object(
      'trips', (select count(*) from kconnect.trips where conductor_id = c.id and started_at >= t0),
      'minutes', (select coalesce(round(sum(extract(epoch from (coalesce(ended_at, last_ping_at, started_at) - started_at))) / 60), 0)
        from kconnect.trips where conductor_id = c.id and started_at >= t0)),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('pattern', r.pattern_id, 'plate', r.plate, 'started', r.started_at, 'ended', r.ended_at) order by r.started_at desc)
      from (select * from kconnect.trips where conductor_id = c.id order by started_at desc limit 8) r), '[]'::jsonb),
    'plates', coalesce((select jsonb_agg(x.plate) from (select plate, max(started_at) m from kconnect.trips
      where conductor_id = c.id and plate is not null group by plate order by m desc limit 4) x), '[]'::jsonb));
end;
$$;

-- only drivers start trips (agents stay at the bus park)
create or replace function public.kc_trip_start(p_token text, p_pattern text, p_plate text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c kconnect.conductors%rowtype := kconnect.person(p_token);
  tid uuid;
begin
  if c.id is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if c.role <> 'driver' then
    return jsonb_build_object('ok', false, 'error', 'not_driver');
  end if;
  if not exists (select 1 from kconnect.patterns where id = p_pattern) then
    return jsonb_build_object('ok', false, 'error', 'unknown_route');
  end if;
  update kconnect.trips set ended_at = now() where conductor_id = c.id and ended_at is null;
  insert into kconnect.trips (pattern_id, source, conductor_id, plate)
  values (p_pattern, 'conductor', c.id, nullif(upper(trim(left(coalesce(p_plate, ''), 20))), ''))
  returning id into tid;
  update kconnect.conductors set last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'tripId', tid);
end;
$$;

-- ---------- live buses: GPS trips plus ESTIMATED buses from recorded departures ----------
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
      -- a departure the driver is also sharing (same plate) is shown once, as the LIVE bus
      select jsonb_agg(jsonb_build_array(
        'dep-' || d.id, d.pattern_id, 0, 0, (extract(epoch from d.departed_at) * 1000)::bigint, 'agent', d.crowding, 0, d.plate))
      from kconnect.departures d
      where not d.cancelled and d.departed_at > now() - interval '4 hours' and d.ends_at > now()
        and not exists (select 1 from kconnect.trips t where d.plate is not null and t.plate = d.plate and t.source = 'conductor'
          and t.ended_at is null and t.last_ping_at > now() - interval '2 minutes' and t.started_at > d.departed_at - interval '30 minutes')), '[]'::jsonb));
$$;

-- ---------- bus park board for riders ----------
create or replace function public.kc_park_board(p_park text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true,
    'board', coalesce((select jsonb_agg(jsonb_build_object('pattern', s.pattern_id, 'waiting', s.waiting, 'nextAt', s.next_at, 'updated', s.updated_at) order by s.pattern_id)
      from kconnect.park_status s where s.park_id = p_park and s.updated_at > now() - interval '45 minutes'), '[]'::jsonb),
    'left', coalesce((select jsonb_agg(jsonb_build_object('pattern', d.pattern_id, 'plate', d.plate, 'at', d.departed_at, 'crowding', d.crowding) order by d.departed_at desc)
      from (select * from kconnect.departures where park_id = p_park and not cancelled and departed_at > now() - interval '60 minutes'
            order by departed_at desc limit 12) d), '[]'::jsonb));
$$;

-- ---------- agents ----------
create or replace function public.kc_agent_home(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
  t0 timestamptz := (now() at time zone 'Africa/Kigali')::date::timestamp at time zone 'Africa/Kigali';
begin
  if a.id is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if a.role <> 'agent' then
    return jsonb_build_object('ok', false, 'error', 'not_agent');
  end if;
  return jsonb_build_object('ok', true, 'name', a.name, 'park', a.park_id,
    'canAddDrivers', coalesce((select (value #>> '{}')::boolean from kconnect.settings where key = 'agents_add_drivers'), true),
    'board', coalesce((select jsonb_agg(jsonb_build_object('pattern', s.pattern_id, 'waiting', s.waiting, 'nextAt', s.next_at, 'updated', s.updated_at))
      from kconnect.park_status s where s.park_id = a.park_id), '[]'::jsonb),
    'departures', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'pattern', d.pattern_id, 'plate', d.plate, 'crowding', d.crowding,
        'at', d.departed_at, 'cancelled', d.cancelled, 'mine', d.agent_id = a.id) order by d.departed_at desc)
      from kconnect.departures d where d.park_id = a.park_id and d.departed_at >= t0), '[]'::jsonb),
    'plates', coalesce((select jsonb_agg(x.plate) from (select plate, max(departed_at) m from kconnect.departures
      where park_id = a.park_id and plate is not null and departed_at > now() - interval '14 days' group by plate order by m desc limit 12) x), '[]'::jsonb),
    'drivers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'hint', c.code_hint, 'active', c.active,
        'lastSeen', c.last_seen_at) order by c.created_at desc)
      from kconnect.conductors c where c.added_by = a.id), '[]'::jsonb));
end;
$$;

create or replace function public.kc_agent_set_park(p_token text, p_park text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
begin
  if a.id is null or a.role <> 'agent' then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if coalesce(length(p_park), 0) not between 2 and 60 then
    return jsonb_build_object('ok', false, 'error', 'bad_park');
  end if;
  update kconnect.conductors set park_id = p_park, last_seen_at = now() where id = a.id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.kc_agent_departure(p_token text, p_pattern text, p_plate text, p_crowding text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
  v_plate text := nullif(upper(trim(left(coalesce(p_plate, ''), 20))), '');
  did bigint;
begin
  if a.id is null or a.role <> 'agent' then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if a.park_id is null then
    return jsonb_build_object('ok', false, 'error', 'no_park');
  end if;
  if not exists (select 1 from kconnect.patterns where id = p_pattern) then
    return jsonb_build_object('ok', false, 'error', 'unknown_route');
  end if;
  -- a double tap records the bus once
  if exists (select 1 from kconnect.departures where park_id = a.park_id and pattern_id = p_pattern and not cancelled
             and coalesce(plate, '') = coalesce(v_plate, '') and departed_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;
  insert into kconnect.departures (park_id, pattern_id, plate, crowding, agent_id, ends_at)
  values (a.park_id, p_pattern, v_plate, case when p_crowding in ('many', 'some', 'full') then p_crowding end, a.id,
    coalesce(kconnect.trip_ends_at(p_pattern, now()), now() + interval '90 minutes'))
  returning id into did;
  -- one fewer bus waiting on the board
  update kconnect.park_status set waiting = greatest(waiting - 1, 0), next_at = null, updated_at = now(), agent_id = a.id
  where park_id = a.park_id and pattern_id = p_pattern;
  update kconnect.conductors set last_seen_at = now() where id = a.id;
  return jsonb_build_object('ok', true, 'id', did);
end;
$$;

create or replace function public.kc_agent_departure_cancel(p_token text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
begin
  if a.id is null or a.role <> 'agent' then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  update kconnect.departures set cancelled = true
  where id = p_id and park_id = a.park_id and departed_at > now() - interval '60 minutes';
  return jsonb_build_object('ok', found);
end;
$$;

-- p_rows: [{ "pattern": "...", "waiting": 2, "nextIn": 5 }]  (nextIn in minutes, null = not known)
create or replace function public.kc_agent_board(p_token text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
  n integer;
begin
  if a.id is null or a.role <> 'agent' then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if a.park_id is null then
    return jsonb_build_object('ok', false, 'error', 'no_park');
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 60 then
    return jsonb_build_object('ok', false, 'error', 'bad_rows');
  end if;
  insert into kconnect.park_status (park_id, pattern_id, waiting, next_at, agent_id, updated_at)
  select a.park_id, r ->> 'pattern', greatest(0, least(50, coalesce((r ->> 'waiting')::integer, 0))),
    case when r ->> 'nextIn' is null then null else now() + make_interval(mins => greatest(0, least(180, (r ->> 'nextIn')::integer))) end,
    a.id, now()
  from jsonb_array_elements(p_rows) r
  where exists (select 1 from kconnect.patterns p where p.id = r ->> 'pattern')
  on conflict (park_id, pattern_id) do update
    set waiting = excluded.waiting, next_at = excluded.next_at, agent_id = excluded.agent_id, updated_at = now();
  get diagnostics n = row_count;
  update kconnect.conductors set last_seen_at = now() where id = a.id;
  return jsonb_build_object('ok', true, 'saved', n);
end;
$$;

create or replace function public.kc_agent_add_driver(p_token text, p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a kconnect.conductors%rowtype := kconnect.person(p_token);
  code text;
  rid uuid;
begin
  if a.id is null or a.role <> 'agent' then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if not coalesce((select (value #>> '{}')::boolean from kconnect.settings where key = 'agents_add_drivers'), true) then
    return jsonb_build_object('ok', false, 'error', 'not_allowed');
  end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  -- at most 20 new drivers a day per agent
  if (select count(*) from kconnect.conductors where added_by = a.id and created_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  code := kconnect.new_code();
  insert into kconnect.conductors (name, phone, operator, code_hash, code_hint, role, added_by)
  values (trim(p_name), nullif(trim(left(coalesce(p_phone, ''), 30)), ''), a.operator, kconnect.sha256(code), right(code, 2), 'driver', a.id)
  returning id into rid;
  return jsonb_build_object('ok', true, 'id', rid, 'code', left(code, 4) || '-' || right(code, 4));
end;
$$;

-- ---------- admin: people (drivers and agents) ----------
create or replace function public.kc_admin_people(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  code text;
  rid uuid;
  week timestamptz := now() - interval '7 days';
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'list' then
    return jsonb_build_object('ok', true, 'people', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'operator', c.operator, 'role', c.role, 'park', c.park_id,
        'hint', c.code_hint, 'active', c.active, 'lastSeen', c.last_seen_at, 'created', c.created_at,
        'addedBy', (select b.name from kconnect.conductors b where b.id = c.added_by),
        'trips7', (select count(*) from kconnect.trips t where t.conductor_id = c.id and t.started_at > week),
        'departures7', (select count(*) from kconnect.departures d where d.agent_id = c.id and d.departed_at > week and not d.cancelled),
        'sharing', exists (select 1 from kconnect.trips t where t.conductor_id = c.id and t.ended_at is null and t.last_ping_at > now() - interval '2 minutes'))
        order by c.role, c.created_at desc)
      from kconnect.conductors c), '[]'::jsonb));
  when 'add' then
    if (p_args ->> 'role') not in ('driver', 'agent') or length(trim(coalesce(p_args ->> 'name', ''))) not between 1 and 80 then
      return jsonb_build_object('ok', false, 'error', 'bad_input');
    end if;
    code := kconnect.new_code();
    insert into kconnect.conductors (name, phone, operator, code_hash, code_hint, role, park_id)
    values (trim(p_args ->> 'name'), nullif(trim(p_args ->> 'phone'), ''), nullif(trim(p_args ->> 'operator'), ''), kconnect.sha256(code), right(code, 2),
      p_args ->> 'role', case when p_args ->> 'role' = 'agent' then nullif(p_args ->> 'park', '') end)
    returning id into rid;
    return jsonb_build_object('ok', true, 'id', rid, 'code', left(code, 4) || '-' || right(code, 4));
  when 'set_park' then
    update kconnect.conductors set park_id = nullif(p_args ->> 'park', '') where id = (p_args ->> 'id')::uuid and role = 'agent';
    return jsonb_build_object('ok', found);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;

-- ---------- admin: bus parks, departures, buses, settings ----------
create or replace function public.kc_admin_ops(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t0 timestamptz := (now() at time zone 'Africa/Kigali')::date::timestamp at time zone 'Africa/Kigali';
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'parks' then
    return jsonb_build_object('ok', true,
      'agents', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'park', c.park_id, 'active', c.active, 'lastSeen', c.last_seen_at))
        from kconnect.conductors c where c.role = 'agent'), '[]'::jsonb),
      'board', coalesce((select jsonb_agg(jsonb_build_object('park', s.park_id, 'pattern', s.pattern_id, 'waiting', s.waiting, 'nextAt', s.next_at, 'updated', s.updated_at))
        from kconnect.park_status s where s.updated_at > now() - interval '12 hours'), '[]'::jsonb),
      'departuresToday', coalesce((select jsonb_object_agg(x.park_id, x.n) from (select park_id, count(*) n from kconnect.departures
        where departed_at >= t0 and not cancelled group by park_id) x), '{}'::jsonb));
  when 'departures' then
    return jsonb_build_object('ok', true, 'departures', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'park', d.park_id, 'pattern', d.pattern_id, 'plate', d.plate, 'crowding', d.crowding,
        'at', d.departed_at, 'cancelled', d.cancelled, 'agent', c.name) order by d.departed_at desc)
      from (select * from kconnect.departures where departed_at >= coalesce(nullif(p_args ->> 'since', '')::timestamptz, t0)
            order by departed_at desc limit 500) d
      left join kconnect.conductors c on c.id = d.agent_id), '[]'::jsonb));
  when 'cancel_departure' then
    update kconnect.departures set cancelled = true where id = (p_args ->> 'id')::bigint;
    return jsonb_build_object('ok', found);
  when 'buses' then
    return jsonb_build_object('ok', true, 'buses', coalesce((
      select jsonb_agg(jsonb_build_object('plate', b.plate, 'lastSeen', b.last_seen, 'pattern', b.pattern, 'trips', b.trips, 'departures', b.departures)
        order by b.last_seen desc)
      from (
        select x.plate, max(x.at) as last_seen, (array_agg(x.pattern order by x.at desc))[1] as pattern,
          count(*) filter (where x.kind = 'trip') as trips, count(*) filter (where x.kind = 'departure') as departures
        from (
          select plate, started_at as at, pattern_id as pattern, 'trip' as kind from kconnect.trips
            where plate is not null and started_at > now() - interval '30 days'
          union all
          select plate, departed_at, pattern_id, 'departure' from kconnect.departures
            where plate is not null and not cancelled and departed_at > now() - interval '30 days'
        ) x group by x.plate
      ) b), '[]'::jsonb));
  when 'settings' then
    return jsonb_build_object('ok', true,
      'agentsAddDrivers', coalesce((select (value #>> '{}')::boolean from kconnect.settings where key = 'agents_add_drivers'), true));
  when 'set_agents_add_drivers' then
    update kconnect.settings set value = to_jsonb(coalesce((p_args ->> 'on')::boolean, true)) where key = 'agents_add_drivers';
    return jsonb_build_object('ok', true);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;

-- housekeeping also clears old departures and stale boards
create or replace function kconnect.housekeeping() returns void
language sql volatile set search_path = '' as $$
  delete from kconnect.pings where source = 'passenger' and at < now() - interval '24 hours';
  delete from kconnect.pings where at < now() - interval '30 days';
  delete from kconnect.sessions where expires_at < now() - interval '1 day';
  delete from kconnect.attempts where at < now() - interval '2 days';
  update kconnect.trips set ended_at = coalesce(last_ping_at, started_at)
    where ended_at is null and coalesce(last_ping_at, started_at) < now() - interval '30 minutes';
  delete from kconnect.push_subs where expires_at < now() - interval '1 day';
  delete from kconnect.messages where created_at < now() - interval '12 months';
  delete from kconnect.usage_devices where day < current_date - 90;
  delete from kconnect.departures where departed_at < now() - interval '180 days';
  delete from kconnect.park_status where updated_at < now() - interval '7 days';
$$;

revoke all on function kconnect.person(text), kconnect.trip_ends_at(text, timestamptz) from public, anon, authenticated;
revoke all on function public.kc_park_board(text), public.kc_agent_home(text), public.kc_agent_set_park(text, text),
  public.kc_agent_departure(text, text, text, text), public.kc_agent_departure_cancel(text, bigint), public.kc_agent_board(text, jsonb),
  public.kc_agent_add_driver(text, text, text), public.kc_admin_people(text, text, jsonb), public.kc_admin_ops(text, text, jsonb) from public;
grant execute on function public.kc_park_board(text), public.kc_agent_home(text), public.kc_agent_set_park(text, text),
  public.kc_agent_departure(text, text, text, text), public.kc_agent_departure_cancel(text, bigint), public.kc_agent_board(text, jsonb),
  public.kc_agent_add_driver(text, text, text), public.kc_admin_people(text, text, jsonb), public.kc_admin_ops(text, text, jsonb) to anon, authenticated;
