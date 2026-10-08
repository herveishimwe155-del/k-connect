-- Anonymous usage counts and statistics for the owner's control centre.
-- A phone makes up a random number and sends it with the pages it opened. We keep only a one-way
-- scrambled code of (number + date): days cannot be linked together and nothing points to a person.

create table kconnect.usage_devices (
  day date not null,
  device text not null,
  primary key (day, device)
);
create table kconnect.usage_views (
  day date not null,
  kind text not null,
  ref text not null default '',
  n integer not null default 0,
  primary key (day, kind, ref)
);
alter table kconnect.usage_devices enable row level security;
alter table kconnect.usage_views enable row level security;
create index if not exists trips_started_idx on kconnect.trips (started_at);
create index if not exists push_subs_created_idx on kconnect.push_subs (created_at);

create or replace function public.kc_usage(p_device text, p_views jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Africa/Kigali')::date;
begin
  if p_device is null or length(p_device) not between 8 and 64
     or jsonb_typeof(p_views) is distinct from 'array' or jsonb_array_length(p_views) > 60 then
    return jsonb_build_object('ok', false);
  end if;
  insert into kconnect.usage_devices (day, device)
  values (d, kconnect.sha256(p_device || ':' || d::text))
  on conflict do nothing;
  insert into kconnect.usage_views (day, kind, ref, n)
  select d, v.kind, v.ref, count(*)::integer
  from (
    select left(e ->> 'k', 12) as kind, left(coalesce(e ->> 'r', ''), 40) as ref
    from jsonb_array_elements(p_views) e
  ) v
  where v.kind in ('site', 'map', 'stop', 'park', 'route', 'bus', 'plan', 'routes', 'alert', 'share', 'install')
  group by v.kind, v.ref
  on conflict (day, kind, ref) do update set n = kconnect.usage_views.n + excluded.n;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.kc_admin_stats(p_pass text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Kigali')::date;
  t0 timestamptz := today::timestamp at time zone 'Africa/Kigali';
  week timestamptz := now() - interval '7 days';
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  return jsonb_build_object(
    'ok', true,
    'today', jsonb_build_object(
      'visitors', (select count(*) from kconnect.usage_devices where day = today),
      'views', coalesce((select jsonb_object_agg(x.kind, x.n) from (
        select kind, sum(n)::integer as n from kconnect.usage_views where day = today group by kind) x), '{}'::jsonb),
      'trips', (select count(*) from kconnect.trips where started_at >= t0),
      'conductorTrips', (select count(*) from kconnect.trips where started_at >= t0 and source = 'conductor'),
      'passengerTrips', (select count(*) from kconnect.trips where started_at >= t0 and source = 'passenger'),
      'conductorsActive', (select count(distinct conductor_id) from kconnect.trips where started_at >= t0 and conductor_id is not null),
      'sharedMinutes', (select coalesce(round(sum(extract(epoch from (coalesce(ended_at, last_ping_at, started_at) - started_at))) / 60), 0)
        from kconnect.trips where started_at >= t0),
      'alerts', (select count(*) from kconnect.push_subs where created_at >= t0),
      'liveNow', (select count(*) from kconnect.trips where ended_at is null and last_ping_at > now() - interval '2 minutes' and not off_route)
    ),
    'unread', (select count(*) from kconnect.messages where done_at is null),
    'days', (
      select jsonb_agg(jsonb_build_object(
        'day', g.d,
        'visitors', (select count(*) from kconnect.usage_devices u where u.day = g.d),
        'trips', (select count(*) from kconnect.trips t
          where t.started_at >= g.d::timestamp at time zone 'Africa/Kigali' and t.started_at < (g.d + 1)::timestamp at time zone 'Africa/Kigali'),
        'plans', (select coalesce(sum(v.n), 0) from kconnect.usage_views v where v.day = g.d and v.kind = 'plan'),
        'alerts', (select coalesce(sum(v.n), 0) from kconnect.usage_views v where v.day = g.d and v.kind = 'alert')
      ) order by g.d)
      from (select generate_series(today - 29, today, interval '1 day')::date as d) g
    ),
    'top', (
      select coalesce(jsonb_object_agg(k.kind, k.items), '{}'::jsonb) from (
        select x.kind, jsonb_agg(jsonb_build_object('ref', x.ref, 'n', x.n) order by x.n desc) as items
        from (
          select kind, ref, n, row_number() over (partition by kind order by n desc) as rn
          from (select kind, ref, sum(n)::integer as n from kconnect.usage_views
                where day > today - 7 and kind in ('stop', 'park', 'route') and ref <> '' group by kind, ref) s
        ) x
        where x.rn <= 8
        group by x.kind
      ) k
    ),
    'tripsByRoute', coalesce((
      select jsonb_agg(jsonb_build_object('ref', r.ref, 'n', r.n) order by r.n desc)
      from (select p.ref, count(*)::integer as n from kconnect.trips t join kconnect.patterns p on p.id = t.pattern_id
            where t.started_at > week group by p.ref order by n desc limit 10) r), '[]'::jsonb),
    'conductors', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'trips', c.trips, 'minutes', c.minutes, 'lastTrip', c.last_trip) order by c.trips desc)
      from (select co.id, co.name, count(t.id)::integer as trips,
              coalesce(round(sum(extract(epoch from (coalesce(t.ended_at, t.last_ping_at, t.started_at) - t.started_at))) / 60), 0)::integer as minutes,
              max(t.started_at) as last_trip
            from kconnect.conductors co
            join kconnect.trips t on t.conductor_id = co.id and t.started_at > week
            group by co.id, co.name) c), '[]'::jsonb)
  );
end;
$$;

-- keep the scrambled daily codes for 90 days (the daily totals stay)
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
$$;

revoke all on function public.kc_usage(text, jsonb), public.kc_admin_stats(text) from public;
grant execute on function public.kc_usage(text, jsonb), public.kc_admin_stats(text) to anon, authenticated;
