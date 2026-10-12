-- owner: SMS numbers for today and the last 7 days, and the daily cap on replies (cost control)
create or replace function public.kc_admin_sms(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Kigali')::date;
  v_cap int;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'status' then
    return jsonb_build_object('ok', true,
      'cap', coalesce((select (value #>> '{}')::int from kconnect.settings where key = 'sms_daily_cap'), 300),
      'today', (select jsonb_build_object('received', count(*), 'sent', count(*) filter (where sent), 'phones', count(distinct phone_hash),
                  'notFound', count(*) filter (where not found))
                from kconnect.sms_log where (created_at at time zone 'Africa/Kigali')::date = today),
      'week', (select jsonb_build_object('received', count(*), 'sent', count(*) filter (where sent), 'phones', count(distinct phone_hash))
                from kconnect.sms_log where (created_at at time zone 'Africa/Kigali')::date > today - 7),
      'top', coalesce((select jsonb_agg(jsonb_build_object('q', x.query, 'n', x.n)) from (
                select query, count(*) n from kconnect.sms_log where found and created_at > now() - interval '7 days' and query is not null
                group by query order by 2 desc limit 5) x), '[]'::jsonb));
  when 'set_cap' then
    v_cap := greatest(10, least(5000, coalesce((p_args ->> 'cap')::int, 300)));
    insert into kconnect.settings (key, value) values ('sms_daily_cap', to_jsonb(v_cap))
      on conflict (key) do update set value = excluded.value;
    return jsonb_build_object('ok', true, 'cap', v_cap);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;
revoke all on function public.kc_admin_sms(text, text, jsonb) from public;
grant execute on function public.kc_admin_sms(text, text, jsonb) to anon, authenticated;
