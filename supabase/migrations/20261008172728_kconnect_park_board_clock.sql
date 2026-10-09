-- the park board also returns the server's clock, so phones with a wrong clock still show the right minutes
create or replace function public.kc_park_board(p_park text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true,
    't', (extract(epoch from now()) * 1000)::bigint,
    'board', coalesce((select jsonb_agg(jsonb_build_object('pattern', s.pattern_id, 'waiting', s.waiting, 'nextAt', s.next_at, 'updated', s.updated_at) order by s.pattern_id)
      from kconnect.park_status s where s.park_id = p_park and s.updated_at > now() - interval '45 minutes'), '[]'::jsonb),
    'left', coalesce((select jsonb_agg(jsonb_build_object('pattern', d.pattern_id, 'plate', d.plate, 'at', d.departed_at, 'crowding', d.crowding) order by d.departed_at desc)
      from (select * from kconnect.departures where park_id = p_park and not cancelled and departed_at > now() - interval '60 minutes'
            order by departed_at desc limit 12) d), '[]'::jsonb));
$$;
