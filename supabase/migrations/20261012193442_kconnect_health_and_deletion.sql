-- System health for the owner: errors that riders' phones hit (anonymous), and the state of every part
-- of K-connect in one place (live buses, trackers, alerts, SMS, scheduled jobs, database size).

create table kconnect.client_errors (
  id bigserial primary key,
  at timestamptz not null default now(),
  page text check (length(page) <= 120),
  message text not null check (length(message) <= 300),
  kind text check (length(kind) <= 20),
  ua text check (length(ua) <= 120),
  ip_hash text
);
alter table kconnect.client_errors enable row level security;
create index client_errors_at_idx on kconnect.client_errors (at desc);
create index client_errors_ip_idx on kconnect.client_errors (ip_hash, at);

-- a phone reports an error it hit (page address, message, browser): no personal data
create or replace function public.kc_client_error(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  ip text := kconnect.sha256(kconnect.client_ip());
begin
  if length(coalesce(p ->> 'message', '')) = 0 then
    return jsonb_build_object('ok', false);
  end if;
  if (select count(*) from kconnect.client_errors e where e.ip_hash = ip and e.at > now() - interval '1 hour') >= 20
     or (select count(*) from kconnect.client_errors e where e.at > now() - interval '1 day') >= 3000 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into kconnect.client_errors (page, message, kind, ua, ip_hash)
  values (left(p ->> 'page', 120), left(p ->> 'message', 300), left(p ->> 'kind', 20), left(p ->> 'ua', 120), ip);
  delete from kconnect.client_errors where at < now() - interval '30 days';
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.kc_admin_health(p_pass text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  jobs jsonb := '[]'::jsonb;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  begin
    select coalesce(jsonb_agg(x), '[]'::jsonb) into jobs from (
      select j.jobname as name, j.schedule,
        (select jsonb_build_object('at', d.start_time, 'status', d.status) from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) as last,
        (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status <> 'succeeded' and d.start_time > now() - interval '1 day') as failed_24h
      from cron.job j where j.jobname like 'kconnect%' order by j.jobname) x;
  exception when others then
    jobs := '[]'::jsonb;
  end;
  return jsonb_build_object('ok', true,
    'now', now(),
    'live', (select jsonb_build_object(
        'drivers', count(*) filter (where t.source = 'conductor'),
        'trackers', count(*) filter (where t.source = 'feed'),
        'passengers', count(*) filter (where t.source = 'passenger'),
        'lastPosition', max(t.last_ping_at))
      from kconnect.trips t where t.ended_at is null and t.last_ping_at > now() - interval '2 minutes' and not t.off_route),
    'lastPositionEver', (select max(last_ping_at) from kconnect.trips),
    'estimated', (select count(*) from kconnect.departures d where not d.cancelled and d.ends_at > now()),
    'trackers', (select jsonb_build_object('total', count(*), 'on', count(*) filter (where g.active),
        'heard', count(*) filter (where g.last_at > now() - interval '3 minutes'), 'onTrip', count(*) filter (where g.trip_id is not null))
      from kconnect.gps_devices g),
    'people', (select jsonb_build_object('drivers', count(*) filter (where c.role = 'driver' and c.active), 'agents', count(*) filter (where c.role = 'agent' and c.active))
      from kconnect.conductors c),
    'alertsWaiting', (select count(*) from kconnect.push_subs s where s.sent_at is null and s.expires_at > now()),
    'smsToday', (select count(*) from kconnect.sms_log l where l.created_at > date_trunc('day', now() at time zone 'Africa/Kigali') at time zone 'Africa/Kigali'),
    'open', jsonb_build_object(
      'messages', (select count(*) from kconnect.messages m where m.done_at is null),
      'reports', (select count(*) from kconnect.reports r where r.done_at is null)),
    'errors', jsonb_build_object(
      'day', (select count(*) from kconnect.client_errors e where e.at > now() - interval '1 day'),
      'week', (select count(*) from kconnect.client_errors e where e.at > now() - interval '7 days'),
      'top', coalesce((select jsonb_agg(x) from (
        select e.message, count(*) as n, max(e.at) as last, (array_agg(e.page order by e.at desc))[1] as page
        from kconnect.client_errors e where e.at > now() - interval '7 days'
        group by e.message order by count(*) desc limit 8) x), '[]'::jsonb)),
    'jobs', jobs,
    'database', jsonb_build_object(
      'sizeMb', round(pg_database_size(current_database()) / 1048576.0),
      'kconnectMb', round((select coalesce(sum(pg_total_relation_size(c.oid)), 0) from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'kconnect' and c.relkind = 'r') / 1048576.0, 1),
      'pings', (select count(*) from kconnect.pings),
      'trips', (select count(*) from kconnect.trips)));
end;
$$;

revoke all on function public.kc_client_error(jsonb), public.kc_admin_health(text) from public;
grant execute on function public.kc_client_error(jsonb), public.kc_admin_health(text) to anon, authenticated;

-- the owner can erase a driver or agent completely (right to deletion): their sign-ins go with them,
-- their past trips and departures stay as anonymous history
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
  when 'delete' then
    delete from kconnect.conductors where id = (p_args ->> 'id')::uuid;
    return jsonb_build_object('ok', found);
  when 'set_park' then
    update kconnect.conductors set park_id = nullif(p_args ->> 'park', '') where id = (p_args ->> 'id')::uuid and role = 'agent';
    return jsonb_build_object('ok', found);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;
