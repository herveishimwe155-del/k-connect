-- Test scripts create conductors with operator 'TEST'; this removes them (once disabled) with their trips,
-- so automatic checks never show up in the owner's statistics.
create or replace function public.kc_admin_cleanup_tests(p_pass text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  delete from kconnect.trips where conductor_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.sessions where conductor_id in (select id from kconnect.conductors where operator = 'TEST' and not active);
  delete from kconnect.conductors where operator = 'TEST' and not active;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'removed', n);
end;
$$;
revoke all on function public.kc_admin_cleanup_tests(text) from public;
grant execute on function public.kc_admin_cleanup_tests(text) to anon, authenticated;
