-- Cloud review candidate. Additive, opt-in only; existing screens stay private.
begin;
set local lock_timeout = '4s';
alter table classroom_private.bingo_rooms add column winner_screen uuid;

create function public.bingo_share_winners(p_code text,p_enabled boolean)
returns boolean language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare u uuid:=auth.uid(); t uuid;
begin
 if u is null or p_enabled is null then raise exception 'Not authorized'; end if;
 -- Lock only the owned room; never alter game phase, scores, or rewards.
 perform 1 from public.desk_games g join classroom_private.bingo_rooms b on b.code=g.code
  where g.code=p_code and g.owner=u and not g.archived
    and g.quiz->>'bingo'='true' and (not p_enabled or (g.phase='finished' and b.phase not in ('open','reveal')))
  for update of b;
 if not found then raise exception 'Finished Bingo room unavailable'; end if;
 if p_enabled then
  select s.ticket into t from quest_private.room_screens s
   where s.room=p_code and s.viewer_owner=u and s.expires>now();
  if t is null then raise exception 'Create an active TV link first'; end if;
 end if;
 update classroom_private.bingo_rooms set winner_screen=t where code=p_code;
 return p_enabled;
end$$;

create function public.bingo_winning_cards(p_code text default null,p_ticket uuid default null)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,pg_temp as $$
declare g public.desk_games; b classroom_private.bingo_rooms;
 s quest_private.room_screens; r record; card integer[]; marks integer[];
 result jsonb:='[]'; coins integer;
begin
 if (p_code is null)=(p_ticket is null) then return result; end if;
 if p_ticket is not null then
  if public.room_watch_action(p_ticket) is null then return result; end if;
  select * into s from quest_private.room_screens where ticket=p_ticket and expires>now();
  if not found or s.room is null then return result; end if;
  select * into g from public.desk_games where code=s.room and owner=s.viewer_owner and not archived;
 else
  if auth.uid() is null then return result; end if;
  select * into g from public.desk_games where code=p_code and owner=auth.uid() and not archived;
 end if;
 if not found or g.phase<>'finished' or g.quiz->>'bingo' is distinct from 'true' then return result; end if;
 select * into b from classroom_private.bingo_rooms where code=g.code;
 if not found or b.phase in ('open','reveal') or (p_ticket is not null and b.winner_screen is distinct from p_ticket) then return result; end if;
 for r in
  select p,ord,seat.card,seat.card2,seat.card3,seat.extra_status,seat.drawn
   from classroom_private.bingo_seats seat
   join lateral jsonb_array_elements(g.players) with ordinality a(p,ord) on p->>'id'=seat.player::text
   where seat.code=g.code and seat.won_at is not null order by seat.won_at,ord
 loop
  if b.team_count>0 then
   select t.card,t.drawn into card,marks from classroom_private.bingo_teams t
    where t.code=g.code and t.team=(r.p->>'team')::integer and t.won_at is not null;
  else
   marks:=r.drawn;card:=null;
   if classroom_private.bingo_line(r.card,marks) then card:=r.card;
   elsif classroom_private.bingo_line(r.card2,marks) then card:=r.card2;
   elsif r.extra_status='purchased' and classroom_private.bingo_line(r.card3,marks) then card:=r.card3;
   end if;
  end if;
  if card is null or not classroom_private.bingo_line(card,marks) then continue; end if;
  select coalesce(max(x.coins),0) into coins from classroom_private.bingo_bonuses x
   where x.session_id=b.session_id and x.player=(r.p->>'id')::uuid;
  result:=result||jsonb_build_array(jsonb_build_object(
   'label','Player '||r.ord,'hero',quest_private.screen_hero(r.p#>>'{look,characterId}'),
   'card',to_jsonb(card),'marked',coalesce((select jsonb_agg(n order by ord)
    from unnest(card) with ordinality a(n,ord) where n=any(marks)),'[]'::jsonb),
   'coins',coins));
 end loop;
 return result;
end$$;
revoke all on function public.bingo_share_winners(text,boolean) from public,anon,authenticated;
revoke all on function public.bingo_winning_cards(text,uuid) from public,anon,authenticated;
grant execute on function public.bingo_share_winners(text,boolean) to authenticated;
grant execute on function public.bingo_winning_cards(text,uuid) to anon,authenticated;
commit;
