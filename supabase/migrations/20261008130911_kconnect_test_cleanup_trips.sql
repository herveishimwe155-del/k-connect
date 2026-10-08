-- Test scripts can also remove the passenger trips they created (by id), so checks never count as real use.
drop function if exists public.kc_admin_cleanup_tests(text);
create or replace function public.kc_admin_cleanup_tests(p_pass text, p_trips uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
  t integer := 0;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  delete from kconnect.trips where conductor_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.sessions where conductor_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.conductors where operator = 'TEST' and not active;
  get diagnostics n = row_count;
  if p_trips is not null then
    -- only recent passenger trips: a test can never remove a conductor's real trip
    delete from kconnect.trips where id = any(p_trips) and source = 'passenger' and started_at > now() - interval '1 day';
    get diagnostics t = row_count;
  end if;
  return jsonb_build_object('ok', true, 'removed', n, 'tripsRemoved', t);
end;
$$;
revoke all on function public.kc_admin_cleanup_tests(text, uuid[]) from public;
grant execute on function public.kc_admin_cleanup_tests(text, uuid[]) to anon, authenticated;

-- this morning's automated passenger checks (seconds-long trips on route 302, 09:26-09:29 Kigali)
delete from kconnect.trips where id in ('399b99e6-92b8-47c2-904f-1433e6473450', '8c8c9bb2-e208-446e-af0f-4f2ae86aa02b', '2b8fd3d6-0c41-49d5-b6b7-2e92f8626afd') and source = 'passenger';
