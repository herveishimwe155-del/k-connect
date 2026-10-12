-- test clean-up also removes the error reports that the automatic checks send (kind 'test')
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
  delete from kconnect.trips where source = 'feed' and started_at > now() - interval '1 day'
    and plate in (select g.plate from kconnect.gps_devices g where g.operator = 'TEST' and g.plate is not null);
  delete from kconnect.gps_devices where operator = 'TEST';
  delete from kconnect.client_errors where kind = 'test';
  delete from kconnect.attempts where kind = 'admin' and not ok and ip = kconnect.client_ip() and at > now() - interval '1 hour';
  return jsonb_build_object('ok', true, 'removed', n, 'tripsRemoved', t);
end;
$$;
