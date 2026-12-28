begin;
-- The PIN and the viewing capability are never interchangeable.
create table quest_private.room_screens (
 show_question boolean not null default false,
 ticket uuid primary key default gen_random_uuid(),
 room text unique references public.desk_games(code) on delete cascade,
 classic uuid unique references public.games(id) on delete cascade,
 viewer_owner uuid not null references auth.users(id) on delete cascade,
 expires timestamptz not null default now()+interval '3 hours',
 check(num_nonnulls(room,classic)=1)
);
alter table quest_private.room_screens enable row level security;
revoke all on quest_private.room_screens from public,anon,authenticated;

create function public.room_tv_link(pin text, enabled boolean, display_question boolean default false) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare u uuid:=auth.uid(); classic_id uuid; room_code text; result uuid;
begin
 if u is null then return null; end if;
 if pin ~ '^[0-9]{7}$' then
   select code into room_code from public.desk_games where owner=u and code=pin and not archived for update;
 elsif pin ~ '^[0-9]{6}$' then
   select id into classic_id from public.games where host_id=u and join_code=pin for update;
 end if;
 if room_code is null and classic_id is null then return null; end if;
 delete from quest_private.room_screens where (room=room_code or classic=classic_id)
   and (enabled is not true or expires<=now() or viewer_owner<>u);
 if enabled then
   insert into quest_private.room_screens(room,classic,viewer_owner) values(room_code,classic_id,u) on conflict do nothing;
   update quest_private.room_screens set show_question=display_question is true where room=room_code or classic=classic_id returning ticket into result;
 end if;
 return result;
end $$;

-- Pseudonyms only. Never forward arbitrary player-supplied strings or JSON.
create function quest_private.screen_hero(candidate text) returns text
language sql immutable set search_path=pg_catalog as $$
 select case when candidate=any(array['fox','panda','dino','robot','cat','penguin','frog','astronaut','bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas']) then candidate else 'fox' end
$$;
revoke all on function quest_private.screen_hero(text) from public,anon,authenticated;

create function public.room_watch(ticket_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare s quest_private.room_screens; g public.desk_games; c public.games;
 prompt text; board jsonb; stage text; style text; n int; total int; ms bigint:=0;
begin
 select * into s from quest_private.room_screens where ticket=ticket_id and expires>now();
 if not found then return null; end if;
 if s.room is not null then
   select * into g from public.desk_games where code=s.room and owner=s.viewer_owner and not archived;
   if not found then return null; end if;
   n:=g.idx+1; total:=jsonb_array_length(g.quiz->'questions');
   style:=case g.quiz->>'arena' when 'boss' then 'Boss Battle' when 'tug' then 'Tug of War'
     else case when g.quiz->>'racing'='true' then 'Racing' when g.challenge in ('remix','survival','quest') then initcap(g.challenge)
     when coalesce((g.quiz->>'teamCount')::int,0)>0 then 'Teams' else 'Classic' end end;
   stage:=g.phase;
   if s.show_question and stage in ('open','reveal') and g.started<=now() then prompt:=left(g.quiz->'questions'->g.idx->>'text',500); end if;
   if stage='open' then
     ms:=floor(extract(epoch from (coalesce(g.paused_at,now())-g.started))*1000);
     if g.paused_at is not null then stage:='paused';
     elsif ms<0 then stage:='countdown';end if;
     ms:=case when ms<0 then -ms else greatest(0,1000*(g.quiz->'questions'->g.idx->>'seconds')::int-ms) end;
   end if;
   select jsonb_agg(jsonb_build_object('name','Player '||i,
    'hero',quest_private.screen_hero(p#>>'{look,characterId}'),
    'score',coalesce((case when g.phase='open' then p->>'previous' else p->>'score' end)::int,0))
    order by i) into board from jsonb_array_elements(g.players) with ordinality as a(p,i);
 else
   select * into c from public.games where id=s.classic and host_id=s.viewer_owner;
   if not found then return null; end if;
   stage:=case when c.status='playing' then 'open' else c.status end;
   n:=case when stage='lobby' then 0 else c.current_question_index+1 end;style:='Classic';
   select count(*) into total from public.questions where quiz_id=c.quiz_id;
   if s.show_question and stage='open' and c.question_started_at<=now() then select left(q.text,500) into prompt from public.questions q where q.quiz_id=c.quiz_id and q.position=n;end if;
   if stage='open' then
    select greatest(0,q.time_limit*1000-floor(extract(epoch from (now()-c.question_started_at))*1000))
      into ms from public.questions q where q.quiz_id=c.quiz_id and q.position=n;
    if ms<=0 then stage:='reveal';end if;
   end if;
   -- In classic games player scores change on submission. Sum only completed questions.
   select jsonb_agg(jsonb_build_object('name','Player '||p.num,'hero',quest_private.screen_hero(p.character_id),
    'score',case when stage='finished' then p.score else coalesce((
      select sum(a.points) from public.answers a join public.questions q on q.id=a.question_id
      where a.game_id=c.id and a.player_id=p.id and q.quiz_id=c.quiz_id and
      (q.position<n or (stage='reveal' and q.position=n))),0) end) order by p.num)
    into board from (select row_number() over(order by joined_at,id) num,id,character_id,score
      from public.players where game_id=c.id) p;
 end if;
 return jsonb_build_object('prompt',prompt,'title','Live game','mode',style,'phase',stage,'round',least(n,total),
   'total',total,'left',coalesce(ms,0),'players',coalesce(board,'[]'));
end $$;
revoke all on function public.room_tv_link(text,boolean,boolean),public.room_watch(uuid) from public,anon,authenticated;
grant execute on function public.room_tv_link(text,boolean,boolean) to authenticated;
grant execute on function public.room_watch(uuid) to anon,authenticated;
commit;
