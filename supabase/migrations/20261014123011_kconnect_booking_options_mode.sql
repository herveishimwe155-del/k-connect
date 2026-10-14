-- the booking page says up front when payments are in test mode (no money taken)
create or replace function public.kc_booking_options(p_pattern text, p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not exists (select 1 from kconnect.booking_routes b join kconnect.patterns p on p.ref = b.ref where p.id = p_pattern and b.enabled)
    then jsonb_build_object('ok', true, 'bookable', false)
  else jsonb_build_object('ok', true, 'bookable', true,
    'testMode', coalesce((select value #>> '{}' from kconnect.settings where key = 'payment_mode'), 'test') = 'test',
    'windows', (select coalesce(jsonb_object_agg(to_char(w at time zone 'Africa/Kigali', 'HH24:MI'), kconnect.seats_left(p_pattern, w)), '{}'::jsonb)
      from generate_series((p_day + time '05:00') at time zone 'Africa/Kigali', (p_day + time '22:30') at time zone 'Africa/Kigali', interval '30 minutes') w))
  end;
$$;
