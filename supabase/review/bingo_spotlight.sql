-- REVIEW ONLY. Apply after classroom_bingo.sql and bingo_proximity.sql.
-- Only the room owner or a valid, unexpired TV capability may see a card.
-- Return only a card's numbers and released marks, never an identity or answer.
begin;
set local lock_timeout='4s';
create function classroom_private.bingo_spotlight_gap(card integer[], marks integer[])
returns integer language sql immutable set search_path=pg_catalog,pg_temp as $$
 with lines as (
  select array(select r*5+c from generate_series(1,5)c) cells from generate_series(0,4)r
  union all select array(select (r-1)*5+c from generate_series(1,5)r) from generate_series(1,5)c
  union all select array[1,7,13,19,25]
  union all select array[5,9,13,17,21]
 )
 select case when array_length(card,1)=25 then min(
  (select count(*)::integer from unnest(cells) n where not coalesce(card[n]=any(marks),false))
 ) end from lines
$$;
create function classroom_private.bingo_spotlight(p_code text,p_ticket uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare g public.desk_games; b classroom_private.bingo_rooms; screen quest_private.room_screens;
 stage text; rec record; card integer[]; marks integer[]; best integer[]; best_marks integer[];
 gap integer; best_gap integer:=3; tie text; best_tie text;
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
 if g.code is null or g.quiz->>'bingo' is distinct from 'true' then return null;end if;
 select * into b from classroom_private.bingo_rooms where code=g.code;
 if not found then return null;end if;
 stage:=case when b.phase in ('open','reveal') then b.phase else g.phase end;
 if stage not in ('reveal','finished') then return null;end if;
 -- At reveal the current draw log is released. Do not run during an open round.
 for rec in
  select t.card,null::integer[] card2,null::integer[] card3,t.round_log log,t.won_at
   from classroom_private.bingo_teams t where t.code=g.code and b.team_count>0
  union all
  select s.card,s.card2,case when s.extra_status='purchased' then s.card3 end,s.draw_log,s.won_at
   from classroom_private.bingo_seats s where s.code=g.code and b.team_count=0
 loop
  if rec.won_at is not null then continue;end if;
  select coalesce(array_agg((e.value#>>'{}')::integer),'{}') into marks
   from jsonb_each(rec.log)e where jsonb_typeof(e.value)='number';
  if classroom_private.bingo_line(rec.card,marks)
   or (rec.card2 is not null and classroom_private.bingo_line(rec.card2,marks))
   or (rec.card3 is not null and classroom_private.bingo_line(rec.card3,marks)) then continue;end if;
  for card in select x from (values(rec.card),(rec.card2),(rec.card3)) v(x) loop
   if card is null then continue;end if;
   gap:=classroom_private.bingo_spotlight_gap(card,marks);
   if gap not between 1 and 2 then continue;end if;
   -- Deterministic within a reveal, so polling never swaps cards mid-display.
   tie:=md5(g.code||':'||g.idx||':'||b.cycle||':'||b.turn||':'||card::text);
   if gap<best_gap or (gap=best_gap and (best_tie is null or tie<best_tie)) then
    best:=card;best_marks:=marks;best_gap:=gap;best_tie:=tie;
   end if;
  end loop;
 end loop;
 if best is null then return null;end if;
 return jsonb_build_object('card',to_jsonb(best),'marked',
  coalesce((select jsonb_agg(n order by ord) from unnest(best) with ordinality a(n,ord)
   where n=any(best_marks)),'[]'::jsonb),'away',best_gap);
end$$;
revoke all on function classroom_private.bingo_spotlight_gap(integer[],integer[]) from public,anon,authenticated;
revoke all on function classroom_private.bingo_spotlight(text,uuid) from public,anon,authenticated;
grant execute on function classroom_private.bingo_spotlight(text,uuid) to anon,authenticated;
create function public.bingo_spotlight(p_code text default null,p_ticket uuid default null) returns jsonb
language sql security invoker set search_path='' as $$
 select classroom_private.bingo_spotlight(p_code,p_ticket)
$$;
revoke all on function public.bingo_spotlight(text,uuid) from public,anon,authenticated;
grant execute on function public.bingo_spotlight(text,uuid) to anon,authenticated;
commit;
