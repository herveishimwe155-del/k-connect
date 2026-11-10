-- A driver can say where the bus really stops (when it turns back before the end of the route), at the
-- start or during the trip. Riders then see "302 to Remera", and the bus isn't offered for stops after it.
alter table kconnect.trips add column if not exists end_k integer;

create or replace function public.kc_trip_set_end(p_token text, p_trip uuid, p_end_k integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  cid uuid := kconnect.conductor_from_token(p_token);
  t kconnect.trips%rowtype;
  n integer;
begin
  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  select * into t from kconnect.trips where id = p_trip and conductor_id = cid and ended_at is null;
  if t.id is null then
    return jsonb_build_object('ok', false, 'error', 'no_trip');
  end if;
  select coalesce(array_length(p.stop_dists, 1), 0) into n from kconnect.patterns p where p.id = t.pattern_id;
  -- null (or the last stop) = the whole route
  if p_end_k is not null and (p_end_k < 1 or p_end_k >= n) then
    return jsonb_build_object('ok', false, 'error', 'bad_stop');
  end if;
  update kconnect.trips set end_k = case when p_end_k is null or p_end_k = n - 1 then null else p_end_k end where id = t.id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.kc_trip_set_end(text, uuid, integer) from public;
grant execute on function public.kc_trip_set_end(text, uuid, integer) to anon, authenticated;

-- the live snapshot carries each bus's final stop (10th field; null = the end of the route)
create or replace function public.kc_live() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    't', (extract(epoch from now()) * 1000)::bigint,
    'v', coalesce((
      select jsonb_agg(jsonb_build_array(
        t.id, t.pattern_id, round(t.along::numeric, 1), round(coalesce(t.speed, 0)::numeric, 1),
        (extract(epoch from t.last_ping_at) * 1000)::bigint, t.source,
        case when t.crowding_at > now() - interval '20 minutes' then t.crowding end,
        kconnect.riders_on(t.id), t.plate, t.end_k))
      from kconnect.trips t
      where t.ended_at is null and t.along is not null and not t.off_route
        and t.last_ping_at > now() - interval '2 minutes'
        and (t.source <> 'passenger' or kconnect.riders_on(t.id) > 0)), '[]'::jsonb)
    || coalesce((
      select jsonb_agg(jsonb_build_array(
        'dep-' || d.id, d.pattern_id, 0, 0, (extract(epoch from d.departed_at) * 1000)::bigint, 'agent', d.crowding, 0, d.plate, null))
      from kconnect.departures d
      where not d.cancelled and d.departed_at > now() - interval '4 hours' and d.ends_at > now()
        and not exists (select 1 from kconnect.trips t where d.plate is not null and t.plate = d.plate and t.source in ('conductor', 'feed')
          and t.ended_at is null and t.last_ping_at > now() - interval '2 minutes' and t.started_at > d.departed_at - interval '30 minutes')), '[]'::jsonb));
$$;
