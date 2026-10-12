-- Next buses by SMS: a small log for limits and the weekly summary. Phone numbers are never stored,
-- only a scrambled code of the number, so each phone can be limited without knowing who it is.
create table kconnect.sms_log (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  phone_hash text not null,
  query text check (length(query) <= 80),
  found boolean not null default false,
  sent boolean not null default false
);
alter table kconnect.sms_log enable row level security;
create index sms_log_phone_idx on kconnect.sms_log (phone_hash, created_at);
create index sms_log_created_idx on kconnect.sms_log (created_at);

-- daily cap on replies (cost control); the owner can change it in the control centre later
insert into kconnect.settings (key, value) values ('sms_daily_cap', '300'::jsonb) on conflict (key) do nothing;

-- the weekly summary also counts SMS questions answered
create or replace function public.kc_admin_week(p_pass text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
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
    e := today - 7 * i;
    s := e - 6;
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
      'sms', (select count(*) from kconnect.sms_log l where (l.created_at at time zone 'Africa/Kigali')::date between s and e),
      'smsPhones', (select count(distinct l.phone_hash) from kconnect.sms_log l where (l.created_at at time zone 'Africa/Kigali')::date between s and e),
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
