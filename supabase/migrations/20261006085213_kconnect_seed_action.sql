-- Passcode-protected upload of the route network (used by scripts/seed-patterns.ts --upload).

create or replace function kconnect.admin_ok(p_pass text) returns boolean
language plpgsql volatile set search_path = '' as $$
declare
  pass_ok boolean;
begin
  if kconnect.too_many_attempts('admin', 8, interval '30 minutes') then
    return false;
  end if;
  select extensions.crypt(coalesce(p_pass, ''), value #>> '{}') = value #>> '{}' into pass_ok
  from kconnect.settings where key = 'admin_hash';
  if not coalesce(pass_ok, false) then
    insert into kconnect.attempts (kind, ip, ok) values ('admin', kconnect.client_ip(), false);
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.kc_admin_seed(p_pass text, p_patterns jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  insert into kconnect.patterns (id, ref, headsign, length_m, lons, lats, cum, stop_dists)
  select p ->> 'id', p ->> 'ref', p ->> 'headsign', (p ->> 'length')::double precision,
    array(select jsonb_array_elements_text(p -> 'lons')::double precision),
    array(select jsonb_array_elements_text(p -> 'lats')::double precision),
    array(select jsonb_array_elements_text(p -> 'cum')::double precision),
    array(select jsonb_array_elements_text(p -> 'dists')::double precision)
  from jsonb_array_elements(p_patterns) p
  on conflict (id) do update set ref = excluded.ref, headsign = excluded.headsign, length_m = excluded.length_m,
    lons = excluded.lons, lats = excluded.lats, cum = excluded.cum, stop_dists = excluded.stop_dists, updated_at = now();
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'upserted', n);
end;
$$;

revoke all on function kconnect.admin_ok(text) from public, anon, authenticated;
revoke all on function public.kc_admin_seed(text, jsonb) from public;
grant execute on function public.kc_admin_seed(text, jsonb) to anon, authenticated;
