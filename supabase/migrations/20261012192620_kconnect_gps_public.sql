-- The website's /api/gps route passes each tracker position here. Protected by the tracker's private
-- key (or the fleet key plus a registered tracker ID), checked inside kconnect.gps_ingest.
create or replace function public.kc_gps(
  p_key text, p_unique text, p_lat double precision, p_lon double precision,
  p_speed real default null, p_heading real default null, p_accuracy real default null, p_fix timestamptz default null
) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select case when length(coalesce(p_key, '')) < 16 then jsonb_build_object('ok', false, 'error', 'forbidden')
    else kconnect.gps_ingest(p_key, nullif(left(p_unique, 64), ''), p_lat, p_lon, p_speed, p_heading, p_accuracy, p_fix) end;
$$;
revoke all on function public.kc_gps(text, text, double precision, double precision, real, real, real, timestamptz) from public;
grant execute on function public.kc_gps(text, text, double precision, double precision, real, real, real, timestamptz) to anon, authenticated;
