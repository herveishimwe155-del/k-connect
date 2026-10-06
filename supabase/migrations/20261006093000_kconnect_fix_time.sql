-- Measure the "impossible jump" check from the last ACCEPTED position, not the last report
-- (an off-route or rejected report must not make the next good one look like a teleport).
alter table kconnect.trips add column if not exists fix_at timestamptz;

create or replace function kconnect.apply_ping(p_trip uuid, p_lat double precision, p_lon double precision,
  p_accuracy real, p_speed real, p_source text)
returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  tr kconnect.trips%rowtype;
  s_along double precision;
  s_off double precision;
  since_fix double precision;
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
  since_fix := extract(epoch from now() - coalesce(tr.fix_at, now() - interval '1 hour'));
  -- search near the last accepted position first (routes that pass the same road twice)
  if tr.along is not null then
    select sn.along, sn.offset_m into s_along, s_off
    from kconnect.snap(tr.pattern_id, p_lat, p_lon, tr.along - 200, tr.along + greatest(1500, since_fix * 25)) sn;
  end if;
  if s_along is null or s_off > tol then
    select sn.along, sn.offset_m into s_along, s_off from kconnect.snap(tr.pattern_id, p_lat, p_lon, 0, 1e12, tol) sn;
  end if;
  implied := case when tr.along is null or s_along is null or since_fix <= 0 then 0 else abs(s_along - tr.along) / since_fix end;
  insert into kconnect.pings (trip_id, source, lat, lon, accuracy, speed, along, offset_m, accepted)
  values (p_trip, p_source, p_lat, p_lon, p_accuracy, p_speed, s_along, s_off, coalesce(s_off <= tol and implied < 40, false));
  if s_along is null or s_off > tol then
    update kconnect.trips set off_route = true, last_ping_at = now() where id = p_trip;
    return jsonb_build_object('ok', true, 'offRoute', true, 'offset', round(coalesce(s_off, 0)));
  end if;
  if implied >= 40 then -- faster than 144 km/h: a GPS glitch
    update kconnect.trips set last_ping_at = now() where id = p_trip;
    return jsonb_build_object('ok', false, 'error', 'implausible_jump');
  end if;
  update kconnect.trips set
    along = s_along, lat = p_lat, lon = p_lon, off_route = false, last_ping_at = now(), fix_at = now(),
    speed = case
      when p_speed is not null and p_speed >= 0 then p_speed
      when tr.along is not null and since_fix between 1 and 120 then greatest(0, (s_along - tr.along) / since_fix)
      else null end
  where id = p_trip;
  return jsonb_build_object('ok', true, 'offRoute', false, 'along', round(s_along::numeric, 1));
end;
$$;
revoke all on function kconnect.apply_ping(uuid, double precision, double precision, real, real, text) from public, anon, authenticated;
