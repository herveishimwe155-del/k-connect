-- Arrival alerts: "tell me when a live 302 is 5 minutes from this stop".
-- Subscriptions last 2 hours and fire once. Only real (live) buses trigger alerts.
-- The VAPID signing key is created by the kc-alerts Edge Function and never leaves the server;
-- riders only receive the public half through kc_config().

create table kconnect.push_subs (
  id bigserial primary key,
  endpoint text not null check (endpoint like 'https://%' and length(endpoint) < 1000),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  pattern_id text not null references kconnect.patterns (id) on delete cascade,
  stop_k integer not null check (stop_k >= 0),
  minutes integer not null check (minutes between 1 and 30),
  lang text not null default 'en' check (lang in ('en', 'rw', 'fr', 'sw')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  sent_at timestamptz,
  last_status integer,
  ip text
);
create index push_subs_pending_idx on kconnect.push_subs (expires_at) where sent_at is null;
alter table kconnect.push_subs enable row level security;
revoke all on kconnect.push_subs from public, anon, authenticated;
revoke all on sequence kconnect.push_subs_id_seq from public, anon, authenticated;

create or replace function public.kc_alert_subscribe(p_sub jsonb, p_pattern text, p_stop_k integer, p_minutes integer, p_lang text default 'en')
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  n_stops integer;
  sid bigint;
begin
  if (select count(*) from kconnect.attempts where kind = 'alert' and ip = kconnect.client_ip() and at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  insert into kconnect.attempts (kind, ip, ok) values ('alert', kconnect.client_ip(), true);
  select array_length(stop_dists, 1) into n_stops from kconnect.patterns where id = p_pattern;
  if n_stops is null or p_stop_k < 0 or p_stop_k >= n_stops then
    return jsonb_build_object('ok', false, 'error', 'unknown_stop');
  end if;
  delete from kconnect.push_subs
  where endpoint = p_sub ->> 'endpoint' and pattern_id = p_pattern and stop_k = p_stop_k and sent_at is null;
  insert into kconnect.push_subs (endpoint, p256dh, auth, pattern_id, stop_k, minutes, lang, expires_at, ip)
  values (p_sub ->> 'endpoint', p_sub #>> '{keys,p256dh}', p_sub #>> '{keys,auth}', p_pattern, p_stop_k,
    greatest(1, least(30, p_minutes)), coalesce(nullif(p_lang, ''), 'en'), now() + interval '2 hours', kconnect.client_ip())
  returning id into sid;
  return jsonb_build_object('ok', true, 'id', sid);
end;
$$;

create or replace function public.kc_alert_cancel(p_id bigint, p_endpoint text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with d as (delete from kconnect.push_subs where id = p_id and endpoint = p_endpoint returning 1)
  select jsonb_build_object('ok', exists (select 1 from d));
$$;

create or replace function public.kc_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'demoMode', (select value from kconnect.settings where key = 'demo_mode'),
    'alerts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'en', a.text_en, 'rw', a.text_rw, 'fr', a.text_fr, 'sw', a.text_sw) order by a.created_at desc)
      from kconnect.service_alerts a where a.active and (a.ends_at is null or a.ends_at > now())), '[]'::jsonb),
    'routes', coalesce((select jsonb_object_agg(o.ref, jsonb_build_object('fare', o.fare_rwf, 'altCode', o.alt_code)) from kconnect.route_overrides o), '{}'::jsonb),
    'vapid', (select value ->> 'publicKey' from kconnect.settings where key = 'vapid')
  );
$$;

revoke all on function public.kc_alert_subscribe(jsonb, text, integer, integer, text), public.kc_alert_cancel(bigint, text) from public;
grant execute on function public.kc_alert_subscribe(jsonb, text, integer, integer, text), public.kc_alert_cancel(bigint, text) to anon, authenticated;

-- run the alert checker every 30 seconds, but only call it when someone is waiting for an alert
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.schedule(
  'kconnect-alerts',
  '30 seconds',
  $job$
    select net.http_post(
      url := 'https://gjvaizfocwbcbgonqtan.supabase.co/functions/v1/kc-alerts',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    )
    where exists (select 1 from kconnect.push_subs where sent_at is null and expires_at > now());
  $job$
);
