-- Messages from the website's contact form (riders, conductors asking for a code, partners).
-- Only the owner reads them, in the control centre (kc_admin_inbox, passcode-protected).

create table kconnect.messages (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('rider', 'conductor', 'partner', 'other')),
  name text not null check (length(name) between 1 and 120),
  contact text not null check (length(contact) between 3 and 160),
  org text check (length(org) <= 160),
  body text not null check (length(body) between 1 and 4000),
  locale text,
  page text,
  ip_hash text,
  done_at timestamptz
);
alter table kconnect.messages enable row level security;
create index messages_created_idx on kconnect.messages (created_at desc);
create index messages_ip_idx on kconnect.messages (ip_hash, created_at);

create or replace function public.kc_contact(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  ip text := kconnect.sha256(kconnect.client_ip());
  v_kind text := coalesce(p ->> 'kind', 'other');
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_contact text := btrim(coalesce(p ->> 'contact', ''));
  v_org text := nullif(btrim(coalesce(p ->> 'org', '')), '');
  v_body text := btrim(coalesce(p ->> 'message', ''));
begin
  -- honeypot: a hidden field people never see; bots fill it in and are quietly ignored
  if coalesce(p ->> 'website', '') <> '' then
    return jsonb_build_object('ok', true);
  end if;
  if v_kind not in ('rider', 'conductor', 'partner', 'other') then
    v_kind := 'other';
  end if;
  if length(v_name) = 0 or length(v_contact) < 3 or length(v_body) = 0 then
    return jsonb_build_object('ok', false, 'error', 'missing');
  end if;
  if (select count(*) from kconnect.messages m where m.ip_hash = ip and m.created_at > now() - interval '1 hour') >= 5
     or (select count(*) from kconnect.messages m where m.created_at > now() - interval '1 day') >= 300 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into kconnect.messages (kind, name, contact, org, body, locale, page, ip_hash)
  values (v_kind, left(v_name, 120), left(v_contact, 160), left(v_org, 160), left(v_body, 4000),
    left(p ->> 'locale', 5), left(p ->> 'page', 80), ip);
  return jsonb_build_object('ok', true);
end;
$$;

-- owner's inbox: list, mark handled / not handled, delete
create or replace function public.kc_admin_inbox(p_pass text, p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not kconnect.admin_ok(p_pass) then
    return jsonb_build_object('ok', false, 'error', 'bad_passcode');
  end if;
  case p_action
  when 'list' then
    return jsonb_build_object('ok', true, 'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'at', m.created_at, 'kind', m.kind, 'name', m.name, 'contact', m.contact,
        'org', m.org, 'body', m.body, 'locale', m.locale, 'page', m.page, 'done', m.done_at is not null) order by m.created_at desc)
      from (select * from kconnect.messages order by created_at desc limit 300) m), '[]'::jsonb));
  when 'done' then
    update kconnect.messages set done_at = case when coalesce((p_args ->> 'done')::boolean, true) then now() end
    where id = (p_args ->> 'id')::bigint;
    return jsonb_build_object('ok', true);
  when 'delete' then
    delete from kconnect.messages where id = (p_args ->> 'id')::bigint;
    return jsonb_build_object('ok', true);
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end case;
end;
$$;

revoke all on function public.kc_contact(jsonb), public.kc_admin_inbox(text, text, jsonb) from public;
grant execute on function public.kc_contact(jsonb), public.kc_admin_inbox(text, text, jsonb) to anon, authenticated;
