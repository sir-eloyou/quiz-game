-- Review-only migration. This adds an optional spectator action feed and
-- leaves the existing room_watch API and game/scoring state unchanged.
begin;
create function public.room_watch_action(ticket_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
 feed jsonb;
 s quest_private.room_screens;
 g public.desk_games;
 action jsonb;
 amount bigint;
 graded_total bigint;
begin
 -- Reuse the existing bearer-capability check, expiry, owner, archive and
 -- pseudonym/score/prompt projection. Do not bypass the existing contract.
 feed:=public.room_watch(ticket_id);
 if feed is null then return null; end if;
 -- The old endpoint includes classic rooms; no extra scene is needed there.
 if feed->>'mode' not in ('Racing','Boss Battle','Tug of War') then return feed; end if;
 select * into s from quest_private.room_screens where ticket=ticket_id and expires>now();
 if not found or s.room is null then return null; end if;
 select * into g from public.desk_games where code=s.room and owner=s.viewer_owner and not archived;
 if not found then return null; end if;

 if feed->>'mode'='Racing' then
   select sum((item->>'points')::int) into amount
     from jsonb_array_elements(g.quiz->'questions') item
     where item->>'kind' not in ('Poll','Word cloud');
   if coalesce(amount,0)<=0 then return feed; end if;
   action:=jsonb_build_object('kind','race','distance',amount,'previous',
     (select coalesce(jsonb_agg(jsonb_build_object('name','Player '||i,
       'score',coalesce((p->>'previous')::int,0)) order by i),'[]'::jsonb)
      from jsonb_array_elements(g.players) with ordinality as a(p,i)));
 else
   select count(*) into graded_total from jsonb_array_elements(g.quiz->'questions') q
    where q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true';
   -- Only aggregate actual correct answers from released rounds. During an
   -- open/countdown/paused round, current answer existence or correctness
   -- cannot alter the feed. No answer content, player IDs or private names.
   with released as (
      select i,p->>'team' as team,quest_private.screen_hero(p#>>'{look,characterId}') as hero,
       (select count(*) from jsonb_each(coalesce(nullif(p->'answers','null'::jsonb),'{}'::jsonb)) ans
         where ans.value->>'correct'='true' and (g.phase<>'open' or ans.key<>g.idx::text)) as hits,
       case when g.phase='reveal' and g.quiz->'questions'->g.idx->>'skipped' is distinct from 'true'
             and p->'answers'->(g.idx::text)->>'correct'='true' then 1 else 0 end as round_hits
       from jsonb_array_elements(g.players) with ordinality a(p,i)
   ), sides as (
     select side,count(r.i) as players,coalesce(sum(r.hits),0) as hits,
      coalesce(sum(r.round_hits),0) as round_hits,
      coalesce((array_agg(r.hero order by r.i) filter (where r.i is not null))[1],'fox') as hero
      from generate_series(0,1) as t(side) left join released r on r.team=side::text group by side
   )
   select case when feed->>'mode'='Boss Battle' then
     jsonb_build_object('kind','boss','health',ceil(jsonb_array_length(g.players)*graded_total*.6),
       'hits',coalesce((select sum(hits) from released),0),'roundHits',coalesce((select sum(round_hits) from released),0))
     else jsonb_build_object('kind','tug','sides',(select jsonb_agg(
       jsonb_build_object('players',players,'hits',hits,'roundHits',round_hits,'hero',hero) order by side) from sides)) end
     into action;
 end if;
 return feed||jsonb_build_object('action',action);
end $$;
revoke all on function public.room_watch_action(uuid) from public,anon,authenticated;
grant execute on function public.room_watch_action(uuid) to anon,authenticated;
commit;
