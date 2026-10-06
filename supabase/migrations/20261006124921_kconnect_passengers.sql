-- Passengers sharing "I'm on this bus".
-- Privacy: the public only ever sees a BUS (trip) position, never a person. A passenger session
-- has no name or account; its raw positions are deleted after 24 hours. Several passengers on
-- the same bus are merged into one bus; a conductor's own position always wins.

alter table kconnect.sessions add column if not exists last_seen_at timestamptz;
alter table kconnect.sessions add column if not exists off_since timestamptz;
create index if not exists sessions_trip_idx on kconnect.sessions (trip_id) where kind = 'passenger';
create index if not exists pings_passenger_at_idx on kconnect.pings (at) where source = 'passenger';

-- Riders sharing a trip right now.
create or replace function kconnect.riders_on(p_trip uuid) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from kconnect.sessions
  where kind = 'passenger' and trip_id = p_trip and expires_at > now() and last_seen_at > now() - interval '90 seconds';
$$;

-- Housekeeping done opportunistically (no cron needed): drop old passenger positions and sessions.
create or replace function kconnect.housekeeping() returns void
language sql volatile set search_path = '' as $$
  delete from kconnect.pings where source = 'passenger' and at < now() - interval '24 hours';
  delete from kconnect.pings where at < now() - interval '30 days';
  delete from kconnect.sessions where expires_at < now() - interval '1 day';
  delete from kconnect.attempts where at < now() - interval '2 days';
  update kconnect.trips set ended_at = coalesce(last_ping_at, started_at)
    where ended_at is null and coalesce(last_ping_at, started_at) < now() - interval '30 minutes';
$$;

create or replace function public.kc_ride_start(p_pattern text, p_lat double precision, p_lon double precision, p_trip uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s_along double precision;
  s_off double precision;
  tid uuid;
  tok text;
begin
  if random() < 0.05 then
    perform kconnect.housekeeping();
  end if;
  if (select count(*) from kconnect.attempts where kind = 'ride_start' and ip = kconnect.client_ip() and at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  insert into kconnect.attempts (kind, ip, ok) values ('ride_start', kconnect.client_ip(), true);
  if not exists (select 1 from kconnect.patterns where id = p_pattern) then
    return jsonb_build_object('ok', false, 'error', 'unknown_route');
  end if;
  -- the rider must actually be on (or right next to) this route
  select sn.along, sn.offset_m into s_along, s_off from kconnect.snap(p_pattern, p_lat, p_lon) sn;
  if s_along is null or s_off > 150 then
    return jsonb_build_object('ok', false, 'error', 'too_far', 'offset', round(coalesce(s_off, 0)));
  end if;
  -- join the bus they tapped, or a live bus on this route right next to them
  select t.id into tid from kconnect.trips t
  where t.ended_at is null and t.pattern_id = p_pattern and t.last_ping_at > now() - interval '2 minutes'
    and t.along is not null and abs(t.along - s_along) < case when t.id = p_trip then 600 else 250 end
  order by (t.id = p_trip) desc, (t.source = 'conductor') desc, abs(t.along - s_along)
  limit 1;
  tok := kconnect.new_token();
  if tid is null then
    -- a new bus driven by passengers: place it right away so riders see it immediately
    insert into kconnect.trips (pattern_id, source) values (p_pattern, 'passenger') returning id into tid;
    perform kconnect.apply_ping(tid, p_lat, p_lon, null, null, 'passenger');
  end if;
  insert into kconnect.sessions (token_hash, kind, trip_id, expires_at, ip, last_seen_at)
  values (kconnect.sha256(tok), 'passenger', tid, now() + interval '3 hours', kconnect.client_ip(), now());
  return jsonb_build_object('ok', true, 'token', tok, 'tripId', tid);
end;
$$;

create or replace function public.kc_ride_report(p_token text, p_lat double precision, p_lon double precision,
  p_accuracy real default null, p_speed real default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  ses kconnect.sessions%rowtype;
  tr kconnect.trips%rowtype;
  s_along double precision;
  s_off double precision;
  other uuid;
  res jsonb;
begin
  select * into ses from kconnect.sessions where token_hash = kconnect.sha256(p_token) and kind = 'passenger' and expires_at > now();
  if not found then
    return jsonb_build_object('ok', false, 'stop', true, 'reason', 'expired');
  end if;
  select * into tr from kconnect.trips where id = ses.trip_id;
  if tr.ended_at is not null then
    delete from kconnect.sessions where token_hash = ses.token_hash;
    return jsonb_build_object('ok', false, 'stop', true, 'reason', 'trip_ended');
  end if;

  -- is the rider still on the route?
  select sn.along, sn.offset_m into s_along, s_off
  from kconnect.snap(tr.pattern_id, p_lat, p_lon, coalesce(tr.along, 0) - 300, coalesce(tr.along, 0) + 3000) sn;
  if s_along is null or s_off > greatest(80, least(150, coalesce(p_accuracy, 30) * 1.5)) then
    update kconnect.sessions set last_seen_at = now(), off_since = coalesce(off_since, now()) where token_hash = ses.token_hash;
    if ses.off_since is not null and ses.off_since < now() - interval '90 seconds' then
      delete from kconnect.sessions where token_hash = ses.token_hash;
      return jsonb_build_object('ok', false, 'stop', true, 'reason', 'left_route');
    end if;
    return jsonb_build_object('ok', true, 'offRoute', true);
  end if;
  update kconnect.sessions set last_seen_at = now(), off_since = null where token_hash = ses.token_hash;

  -- reached the end of the route: thank you, stop
  if s_along >= (select p.stop_dists[array_length(p.stop_dists, 1)] from kconnect.patterns p where p.id = tr.pattern_id) - 30 then
    delete from kconnect.sessions where token_hash = ses.token_hash;
    if tr.source = 'passenger' and kconnect.riders_on(tr.id) = 0 then
      update kconnect.trips set ended_at = now() where id = tr.id;
    end if;
    return jsonb_build_object('ok', true, 'stop', true, 'reason', 'arrived');
  end if;

  if tr.source <> 'passenger' then
    -- a conductor (or feed) drives this bus's position; passengers only count as riders
    update kconnect.trips set riders = kconnect.riders_on(tr.id) where id = tr.id;
    return jsonb_build_object('ok', true, 'riders', kconnect.riders_on(tr.id));
  end if;

  -- passenger-driven bus: move it (several riders: each report moves it, rate-limited per trip)
  if tr.last_ping_at is null or now() - tr.last_ping_at >= interval '2 seconds' then
    res := kconnect.apply_ping(tr.id, p_lat, p_lon, p_accuracy, p_speed, 'passenger');
  end if;

  -- merge into a conductor bus (or another passenger bus) right next to this one
  select t.id into other from kconnect.trips t
  where t.ended_at is null and t.pattern_id = tr.pattern_id and t.id <> tr.id
    and t.last_ping_at > now() - interval '60 seconds' and t.along is not null and abs(t.along - s_along) < 150
  order by (t.source = 'conductor') desc, t.started_at
  limit 1;
  if other is not null then
    update kconnect.sessions set trip_id = other where trip_id = tr.id and kind = 'passenger';
    update kconnect.trips set ended_at = now() where id = tr.id;
    update kconnect.trips set riders = kconnect.riders_on(other) where id = other;
    return jsonb_build_object('ok', true, 'tripId', other, 'merged', true);
  end if;

  update kconnect.trips set riders = kconnect.riders_on(tr.id) where id = tr.id;
  return coalesce(res, jsonb_build_object('ok', true)) || jsonb_build_object('tripId', tr.id, 'riders', kconnect.riders_on(tr.id));
end;
$$;

create or replace function public.kc_ride_end(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  ses kconnect.sessions%rowtype;
begin
  delete from kconnect.sessions where token_hash = kconnect.sha256(p_token) and kind = 'passenger' returning * into ses;
  if ses.trip_id is not null then
    update kconnect.trips set riders = kconnect.riders_on(ses.trip_id) where id = ses.trip_id;
    update kconnect.trips set ended_at = now()
    where id = ses.trip_id and source = 'passenger' and ended_at is null and kconnect.riders_on(ses.trip_id) = 0;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- live feed: passenger buses only count while someone is still sharing them
create or replace function public.kc_live() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    't', (extract(epoch from now()) * 1000)::bigint,
    'v', coalesce(jsonb_agg(jsonb_build_array(
      t.id, t.pattern_id, round(t.along::numeric, 1), round(coalesce(t.speed, 0)::numeric, 1),
      (extract(epoch from t.last_ping_at) * 1000)::bigint, t.source,
      case when t.crowding_at > now() - interval '20 minutes' then t.crowding end,
      kconnect.riders_on(t.id), t.plate
    )), '[]'::jsonb))
  from kconnect.trips t
  where t.ended_at is null and t.along is not null and not t.off_route
    and t.last_ping_at > now() - interval '2 minutes'
    and (t.source <> 'passenger' or kconnect.riders_on(t.id) > 0);
$$;

revoke all on function kconnect.riders_on(uuid), kconnect.housekeeping() from public, anon, authenticated;
revoke all on function public.kc_ride_start(text, double precision, double precision, uuid),
  public.kc_ride_report(text, double precision, double precision, real, real), public.kc_ride_end(text) from public;
grant execute on function public.kc_ride_start(text, double precision, double precision, uuid),
  public.kc_ride_report(text, double precision, double precision, real, real), public.kc_ride_end(text) to anon, authenticated;
