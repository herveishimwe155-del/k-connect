-- the passcode check records failed tries, so the weekly summary may write
alter function public.kc_admin_week(text) volatile;
