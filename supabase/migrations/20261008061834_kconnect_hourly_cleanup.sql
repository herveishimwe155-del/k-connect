-- Make the privacy promises hold by the clock, not only when someone happens to use the app:
-- housekeeping now runs every hour, and also drops expired alert subscriptions and year-old contact messages.
create or replace function kconnect.housekeeping() returns void
language sql volatile set search_path = '' as $$
  delete from kconnect.pings where source = 'passenger' and at < now() - interval '24 hours';
  delete from kconnect.pings where at < now() - interval '30 days';
  delete from kconnect.sessions where expires_at < now() - interval '1 day';
  delete from kconnect.attempts where at < now() - interval '2 days';
  update kconnect.trips set ended_at = coalesce(last_ping_at, started_at)
    where ended_at is null and coalesce(last_ping_at, started_at) < now() - interval '30 minutes';
  delete from kconnect.push_subs where expires_at < now() - interval '1 day';
  delete from kconnect.messages where created_at < now() - interval '12 months';
$$;

select cron.schedule('kconnect-housekeeping', '7 * * * *', 'select kconnect.housekeeping()');
