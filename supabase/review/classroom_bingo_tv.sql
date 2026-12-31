-- REVIEW ONLY. Requires classroom_bingo.sql and the existing room_watch_action.
-- Reuses the existing bearer-ticket authorization; never exposes individual cards.
begin;
create function public.room_watch_bingo(ticket_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare feed jsonb; screen quest_private.room_screens; g public.desk_games;
 room classroom_private.bingo_rooms; stage text; round_key text; q jsonb; draws bigint; winners bigint; ms bigint;
begin
 feed:=public.room_watch_action(ticket_id);
 if feed is null then return null;end if;
 select * into screen from quest_private.room_screens where ticket=ticket_id and expires>now();
 if not found or screen.room is null then return feed;end if;
 select * into g from public.desk_games where code=screen.room and owner=screen.viewer_owner and not archived;
 if not found or g.quiz->>'bingo' is distinct from 'true' then return feed;end if;
 select * into room from classroom_private.bingo_rooms where code=g.code;
 if not found then return feed;end if;
 stage:=feed->>'phase';
 round_key:='main:'||g.idx;
 if room.phase in ('open','reveal') then
  stage:=room.phase;round_key:='ot:'||room.cycle||':'||room.turn;
  q:=g.quiz->'questions'->(room.order_indices[room.turn+1]);
  ms:=greatest(0,coalesce((q->>'seconds')::bigint,30)*1000-floor(extract(epoch from (now()-room.started))*1000)::bigint);
  feed:=feed||jsonb_build_object('phase',stage,'round',room.turn+1,'total',array_length(room.order_indices,1),
   'left',case when stage='open' then ms else 0 end,
   'prompt',case when screen.show_question then left(q->>'text',500) end);
 end if;
 select count(*) into draws from classroom_private.bingo_seats b cross join lateral jsonb_each(b.draw_log) e
  where b.code=g.code and jsonb_typeof(e.value)='number' and (stage<>'open' or e.key<>round_key);
 if room.team_count>0 then
  select count(*) into draws from classroom_private.bingo_teams b cross join lateral jsonb_each(b.round_log) e
   where b.code=g.code and jsonb_typeof(e.value)='number' and (stage<>'open' or e.key<>round_key);
 end if;
 if stage in ('reveal','finished') then
  select count(*) into winners from classroom_private.bingo_seats where code=g.code and won_at is not null;
  if room.team_count>0 then
   select count(*) into winners from classroom_private.bingo_teams where code=g.code and won_at is not null;
  end if;
 else winners:=0;end if;
 return feed||jsonb_build_object('mode','Scripture Bingo','action',jsonb_build_object(
  'kind','bingo','players',jsonb_array_length(g.players),'teams',room.team_count,'draws',draws,'winners',winners));
end$$;
revoke all on function public.room_watch_bingo(uuid) from public,anon,authenticated;
grant execute on function public.room_watch_bingo(uuid) to anon,authenticated;
commit;
