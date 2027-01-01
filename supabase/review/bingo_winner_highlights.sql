-- REVIEW ONLY. Read-only, final Bingo highlight projection. No payouts or writes.
begin;
set local lock_timeout='4s';
create function classroom_private.bingo_winner_highlights(p_code text,p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare g public.desk_games; b classroom_private.bingo_rooms; screen quest_private.room_screens;
 rec record; card integer[]; winning integer[]; marks integer[]; log jsonb; coins integer;
 result jsonb:='[]'::jsonb;
begin
 if (p_code is null)=(p_ticket is null) then return null;end if;
 if p_ticket is not null then
  if public.room_watch_action(p_ticket) is null then return null;end if;
  select * into screen from quest_private.room_screens where ticket=p_ticket and expires>now();
  if not found or screen.room is null then return null;end if;
  select * into g from public.desk_games where code=screen.room and owner=screen.viewer_owner and not archived;
 else
  if auth.uid() is null then return null;end if;
  select * into g from public.desk_games where code=p_code and owner=auth.uid() and not archived;
 end if;
 if g.code is null or g.quiz->>'bingo' is distinct from 'true' or g.phase<>'finished' then return null;end if;
 select * into b from classroom_private.bingo_rooms where code=g.code;
 if not found or b.phase in ('open','reveal') then return null;end if;
 for rec in
  select s.player,s.card,s.card2,s.card3,s.extra_status,s.draw_log,s.won_at,p,ordinal
   from classroom_private.bingo_seats s
   join lateral jsonb_array_elements(g.players) with ordinality as j(p,ordinal) on j.p->>'id'=s.player::text
   where s.code=g.code and s.won_at is not null
   order by s.won_at,s.player
 loop
  if b.team_count>0 then
   select t.card,t.round_log into card,log from classroom_private.bingo_teams t
    where t.code=g.code and t.team=(rec.p->>'team')::integer and t.won_at is not null;
   if not found then continue;end if;
  else log:=rec.draw_log;end if;
  select coalesce(array_agg(distinct (e.value#>>'{}')::integer),'{}') into marks
   from jsonb_each(log)e where jsonb_typeof(e.value)='number';
  winning:=null;
  if b.team_count>0 then
   if classroom_private.bingo_line(card,marks) then winning:=card;end if;
  else
   for card in select x from (values(rec.card),(rec.card2),(case when rec.extra_status='purchased' then rec.card3 end)) v(x) loop
    if card is not null and classroom_private.bingo_line(card,marks) then winning:=card;exit;end if;
   end loop;
  end if;
  if winning is null then continue;end if;
  select x.coins into coins from classroom_private.bingo_bonuses x where x.session_id=b.session_id and x.player=rec.player;
  result:=result||jsonb_build_array(jsonb_build_object(
   'name',case when p_ticket is not null then 'Player '||rec.ordinal else left(rec.p->>'name',40) end,'card',to_jsonb(winning),
   'marked',coalesce((select jsonb_agg(n order by ord) from unnest(winning) with ordinality a(n,ord) where n=any(marks)),'[]'::jsonb),
   'coins',coins,'xp',null));
 end loop;
 return result;
end$$;
revoke all on function classroom_private.bingo_winner_highlights(text,uuid) from public,anon,authenticated;
grant execute on function classroom_private.bingo_winner_highlights(text,uuid) to anon,authenticated;
create function public.bingo_winner_highlights(p_code text default null,p_ticket uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select classroom_private.bingo_winner_highlights(p_code,p_ticket)
$$;
revoke all on function public.bingo_winner_highlights(text,uuid) from public,anon,authenticated;
grant execute on function public.bingo_winner_highlights(text,uuid) to anon,authenticated;
commit;
