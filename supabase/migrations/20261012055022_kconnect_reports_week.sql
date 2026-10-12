-- Riders can report a problem (anonymous: no name or phone), and the owner gets a weekly summary.

create table kconnect.reports (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('no_show', 'late', 'minutes_wrong', 'stop_wrong', 'bus_wrong', 'full', 'board_wrong', 'other')),
  stop_id text check (length(stop_id) <= 40),
  park_id text check (length(park_id) <= 40),
  pattern_id text check (length(pattern_id) <= 40),
  vehicle_id text check (length(vehicle_id) <= 80),
  note text check (length(note) <= 500),
  locale text,
  ip_hash text,
  done_at timestamptz
);
alter table kconnect.reports enable row level security;
create index reports_created_idx on kconnect.reports (created_at desc);
create index reports_ip_idx on kconnect.reports (ip_hash, created_at);

-- a rider reports a problem with a stop, bus park, route or bus
create or replace function public.kc_report(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  ip text := kconnect.sha256(kconnect.client_ip());
  v_kind text := coalesce(p ->> 'kind', 'other');
begin
  if v_kind not in ('no_show', 'late', 'minutes_wrong', 'stop_wrong', 'bus_wrong', 'full', 'board_wrong', 'other') then
    return jsonb_build_object('ok', false, 'error', 'bad_kind');
  end if;
  if coalesce(p ->> 'stop', p ->> 'park', p ->> 'pattern', p ->> 'bus') is null then
    return jsonb_build_object('ok', false, 'error', 'missing');
  end if;
  if (select count(*) from kconnect.reports r where r.ip_hash = ip and r.created_at > now() - interval '1 hour') >= 10
     or (select count(*) from kconnect.reports r where r.created_at > now() - interval '1 day') >= 2000 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into kconnect.reports (kind, stop_id, park_id, pattern_id, vehicle_id, note, locale, ip_hash)
  values (v_kind, left(p ->> 'stop', 40), left(p ->> 'park', 40), left(p ->> 'pattern', 40), left(p ->> 'bus', 80),
    nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), left(p ->> 'locale', 5), ip);
  -- reports are kept for a year
  delete from kconnect.reports where created_at < now() - interval '365 days';
  return jsonb_build_object('ok', true);
end;
$$;

-- owner: list, mark handled / not handled, delete
create or replace function public.kc_admin_reports(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'list' then
    return jsonb_build_object('ok', true, 'reports', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'kind', r.kind, 'stop', r.stop_id, 'park', r.park_id,
        'pattern', r.pattern_id, 'bus', r.vehicle_id, 'note', r.note, 'locale', r.locale, 'done', r.done_at is not null) order by r.created_at desc)
      from (select * from kconnect.reports order by created_at desc limit 500) r), '[]'::jsonb));
  when 'done' then
    update kconnect.reports set done_at = case when coalesce((p_args ->> 'done')::boolean, true) then now() end
    where id = (p_args ->> 'id')::bigint;
    return jsonb_build_object('ok', true);
  when 'delete' then
    delete from kconnect.reports where id = (p_args ->> 'id')::bigint;
    return jsonb_build_object('ok', true);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;

-- owner: this week (the last 7 days, Kigali time) next to the week before
create or replace function public.kc_admin_week(p_pass text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Kigali')::date;
  w jsonb := '[]'::jsonb;
  s date;
  e date;
  i int;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  for i in 0..1 loop
    e := today - 7 * i;          -- last day of the week (inclusive)
    s := e - 6;                  -- first day
    w := w || jsonb_build_array(jsonb_build_object(
      'from', s, 'to', e,
      'phoneDays', (select count(*) from kconnect.usage_devices d where d.day between s and e),
      'busiestDay', (select jsonb_build_object('day', d.day, 'phones', count(*)) from kconnect.usage_devices d
                     where d.day between s and e group by d.day order by count(*) desc, d.day desc limit 1),
      'mapOpens', (select coalesce(sum(n), 0) from kconnect.usage_views v where v.day between s and e and v.kind = 'map'),
      'boards', (select coalesce(sum(n), 0) from kconnect.usage_views v where v.day between s and e and v.kind in ('stop', 'park')),
      'plans', (select coalesce(sum(n), 0) from kconnect.usage_views v where v.day between s and e and v.kind = 'plan'),
      'installs', (select coalesce(sum(n), 0) from kconnect.usage_views v where v.day between s and e and v.kind = 'install'),
      'driverTrips', (select count(*) from kconnect.trips t where t.source = 'conductor'
                      and (t.started_at at time zone 'Africa/Kigali')::date between s and e),
      'passengerTrips', (select count(*) from kconnect.trips t where t.source = 'passenger'
                         and (t.started_at at time zone 'Africa/Kigali')::date between s and e),
      'liveMinutes', (select coalesce(round(sum(extract(epoch from (coalesce(t.ended_at, t.last_ping_at) - t.started_at)) / 60)), 0)::int
                      from kconnect.trips t where t.source = 'conductor' and (t.started_at at time zone 'Africa/Kigali')::date between s and e),
      'departures', (select count(*) from kconnect.departures d where not d.cancelled
                     and (d.departed_at at time zone 'Africa/Kigali')::date between s and e),
      'messages', (select count(*) from kconnect.messages m where (m.created_at at time zone 'Africa/Kigali')::date between s and e),
      'reports', (select count(*) from kconnect.reports r where (r.created_at at time zone 'Africa/Kigali')::date between s and e),
      'topStops', coalesce((select jsonb_agg(jsonb_build_object('ref', x.ref, 'n', x.n)) from (
                    select v.ref, sum(v.n)::int n from kconnect.usage_views v where v.day between s and e and v.kind = 'stop' and v.ref is not null
                    group by v.ref order by 2 desc limit 3) x), '[]'::jsonb),
      'topParks', coalesce((select jsonb_agg(jsonb_build_object('ref', x.ref, 'n', x.n)) from (
                    select v.ref, sum(v.n)::int n from kconnect.usage_views v where v.day between s and e and v.kind = 'park' and v.ref is not null
                    group by v.ref order by 2 desc limit 3) x), '[]'::jsonb),
      'reportKinds', coalesce((select jsonb_object_agg(x.kind, x.n) from (
                    select r.kind, count(*) n from kconnect.reports r where (r.created_at at time zone 'Africa/Kigali')::date between s and e group by r.kind) x), '{}'::jsonb)
    ));
  end loop;
  return jsonb_build_object('ok', true, 'thisWeek', w -> 0, 'lastWeek', w -> 1,
    'people', jsonb_build_object(
      'drivers', (select count(*) from kconnect.conductors c where c.role = 'driver' and c.active),
      'agents', (select count(*) from kconnect.conductors c where c.role = 'agent' and c.active)),
    'openReports', (select count(*) from kconnect.reports r where r.done_at is null),
    'openMessages', (select count(*) from kconnect.messages m where m.done_at is null));
end;
$$;

revoke all on function public.kc_report(jsonb), public.kc_admin_reports(text, text, jsonb), public.kc_admin_week(text) from public;
grant execute on function public.kc_report(jsonb), public.kc_admin_reports(text, text, jsonb), public.kc_admin_week(text) to anon, authenticated;
