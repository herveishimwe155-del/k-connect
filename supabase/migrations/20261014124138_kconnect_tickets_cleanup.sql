-- tickets: unpaid ones give their seat back after 15 minutes, payment phone codes are forgotten after
-- 30 days, and tickets are deleted after 12 months (kept that long for accounting); runs every night
create or replace function kconnect.tickets_cleanup() returns void
language sql volatile set search_path = '' as $$
  update kconnect.tickets set status = 'expired' where status = 'pending' and created_at < now() - interval '15 minutes';
  update kconnect.tickets set phone_hash = null where phone_hash is not null and created_at < now() - interval '30 days';
  delete from kconnect.tickets where created_at < now() - interval '12 months';
$$;
select cron.schedule('kconnect-tickets-cleanup', '17 1 * * *', 'select kconnect.tickets_cleanup()');
