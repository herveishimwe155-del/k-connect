-- test cleanup also removes what test agents recorded (departures, park board rows) and drivers they added
create or replace function public.kc_admin_cleanup_tests(p_pass text, p_trips uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
  t integer := 0;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  -- drivers added by a test agent are test people too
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
    -- only recent passenger trips: a test can never remove a driver's real trip
    delete from kconnect.trips where id = any(p_trips) and source = 'passenger' and started_at > now() - interval '1 day';
    get diagnostics t = row_count;
  end if;
  return jsonb_build_object('ok', true, 'removed', n, 'tripsRemoved', t);
end;
$$;
