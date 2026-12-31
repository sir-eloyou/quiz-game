-- REVIEW ONLY. Read-only, aggregate proximity for authorized hosts / TV tickets.
-- No card numbers, player identifiers, answers, or unreleased draws are returned.
begin;
create function classroom_private.bingo_near_columns(card integer[], drawn integer[])
returns integer[] language sql immutable set search_path=pg_catalog,pg_temp as $$
 with lines as (
  select array(select r*5+c from generate_series(1,5)c) as cells from generate_series(0,4)r
  union all
  select array(select (r-1)*5+c from generate_series(1,5)r) from generate_series(1,5)c
  union all select array[1,7,13,19,25]
  union all select array[5,9,13,17,21]
 ), gaps as (
  select array(select n from unnest(cells)n where not coalesce(card[n]=any(drawn),false)) missing
  from lines
 )
 select case when classroom_private.bingo_line(card,drawn) then '{}'::integer[]
  else coalesce(array_agg(distinct ((missing[1]-1)%5)+1 order by ((missing[1]-1)%5)+1)
   filter(where cardinality(missing)=1),'{}'::integer[]) end from gaps
$$;
create function classroom_private.bingo_signal(p_code text,p_ticket uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare g public.desk_games; b classroom_private.bingo_rooms; screen quest_private.room_screens;
 active_key text; stage text; rec record; card integer[]; marks integer[]; cols integer[];
 all_cols integer[]:='{}'; near_count integer:=0; has_near boolean;
begin
 if (p_code is null)=(p_ticket is null) then return null;end if;
 if p_ticket is not null then
  -- The existing TV capability must still be valid, unexpired and unrevoked.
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
 if stage='open' then
  active_key:=case when b.phase='open' then 'ot:'||b.cycle||':'||b.turn else 'main:'||g.idx end;
 end if;
 -- Marks are rebuilt from released logs, never from drawn (which includes
 -- the current open round). A team is counted once, not once per member.
 if b.team_count>0 then
  for rec in select t.card,t.round_log as log from classroom_private.bingo_teams t where t.code=g.code loop
   select coalesce(array_agg((e.value#>>'{}')::integer),'{}') into marks
    from jsonb_each(rec.log)e where jsonb_typeof(e.value)='number' and (active_key is null or e.key<>active_key);
   cols:=classroom_private.bingo_near_columns(rec.card,marks);
   if cardinality(cols)>0 then near_count:=near_count+1;all_cols:=all_cols||cols;end if;
  end loop;
 else
  for rec in select s.card,s.card2,case when s.extra_status='purchased' then s.card3 end as card3,s.draw_log as log
    from classroom_private.bingo_seats s where s.code=g.code loop
   select coalesce(array_agg((e.value#>>'{}')::integer),'{}') into marks
    from jsonb_each(rec.log)e where jsonb_typeof(e.value)='number' and (active_key is null or e.key<>active_key);
   has_near:=false;
   -- Once a player has a released winning card, do not advertise that
   -- player's other card as still approaching a win.
   if classroom_private.bingo_line(rec.card,marks) or classroom_private.bingo_line(rec.card2,marks)
      or (rec.card3 is not null and classroom_private.bingo_line(rec.card3,marks)) then continue;end if;
   for card in select x from (values(rec.card),(rec.card2),(rec.card3)) v(x) loop
    if card is null then continue;end if;
    cols:=classroom_private.bingo_near_columns(card,marks);
    if cardinality(cols)>0 then has_near:=true;all_cols:=all_cols||cols;end if;
   end loop;
   if has_near then near_count:=near_count+1;end if;
  end loop;
 end if;
 return jsonb_build_object('letters',coalesce((select jsonb_agg(substr('BINGO',n,1) order by n)
   from (select distinct unnest(all_cols) n)x),'[]'::jsonb),'near',near_count);
end$$;
revoke all on function classroom_private.bingo_near_columns(integer[],integer[]) from public,anon,authenticated;
revoke all on function classroom_private.bingo_signal(text,uuid) from public,anon,authenticated;
grant execute on function classroom_private.bingo_signal(text,uuid) to anon,authenticated;
create function public.bingo_signal(p_code text default null,p_ticket uuid default null) returns jsonb
language sql security invoker set search_path='' as $$
 select classroom_private.bingo_signal(p_code,p_ticket)
$$;
revoke all on function public.bingo_signal(text,uuid) from public,anon,authenticated;
grant execute on function public.bingo_signal(text,uuid) to anon,authenticated;
commit;
