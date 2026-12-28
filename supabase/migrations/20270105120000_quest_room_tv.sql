begin;
-- A teacher must explicitly enable a TV ticket for an owned classroom room.
-- Kept separate from quiz codes, player seat tokens, and duel tickets.
create table if not exists quest_private.room_broadcasts (
  room_code text primary key references public.desk_games(code) on delete cascade,
  ticket uuid unique not null default gen_random_uuid(),
  show_question boolean not null default false,
  expires timestamptz not null default (now() + interval '8 hours')
);
alter table quest_private.room_broadcasts enable row level security;
revoke all on quest_private.room_broadcasts from public, anon, authenticated;

create or replace function public.quest_room_tv_link(room_code text, enabled boolean, display_question boolean default false)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  g public.desk_games;
  result uuid;
begin
  -- Lock the owned room so an archive/finish or revoke cannot race enabling.
  if auth.uid() is null then return null; end if;
  select * into g from public.desk_games where code=room_code and owner=auth.uid() for update;
  if not found then return null; end if;
  if enabled is not true then
    delete from quest_private.room_broadcasts b where b.room_code=g.code;
    return null;
  end if;
  if g.archived or g.phase='finished' or g.created<now()-interval '8 hours' then return null; end if;
  insert into quest_private.room_broadcasts as b(room_code,expires,show_question)
    values(g.code,least(now()+interval '8 hours',g.created+interval '8 hours'),display_question is true)
    on conflict on constraint room_broadcasts_pkey do update
      set ticket=case when b.expires<=now() then gen_random_uuid() else b.ticket end, expires=excluded.expires,show_question=excluded.show_question;
  select b.ticket into result from quest_private.room_broadcasts b where b.room_code=g.code;
  return result;
end $$;

-- Ticket-only, bounded, read-only projection. Never call the room state
-- machine. Never return the class/quiz title, roster, real names, IDs, PINs,
-- answer content, unapproved question text, accuracy, individual grades, access code, or credentials.
-- Score gains are hidden until the room host reveals the round.
create or replace function public.quest_room_watch(ticket_id uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select jsonb_build_object(
    'title','Live quiz',
    'mode',case when g.quiz->>'arena'='boss' then 'Boss Battle'
                when g.quiz->>'arena'='tug' then 'Tug of War'
                when g.quiz->'racing'='true'::jsonb then 'Racing'
                when coalesce(g.quiz->>'teamCount','0') in ('2','3','4') then 'Team quiz'
                else 'Classic quiz' end,
    'phase',case when g.phase='open' and g.started>now() then 'countdown' else g.phase end,
    'round',greatest(0,g.idx+1), 'total',jsonb_array_length(g.quiz->'questions'),
    'left',case when g.phase='open' and g.started>now() then greatest(0,round(extract(epoch from (g.started-now()))*1000))
                when g.phase='open' then greatest(0,coalesce((g.quiz->'questions'->g.idx->>'seconds')::int,0)*1000
                  -round(extract(epoch from (coalesce(g.paused_at,now())-g.started))*1000))
                else 0 end,
    'paused',g.paused_at is not null,
    'activity',case when b.show_question and g.phase in ('open','reveal') and g.started<=now() then jsonb_build_object('kind',left(g.quiz->'questions'->g.idx->>'kind',50),'text',left(g.quiz->'questions'->g.idx->>'text',500)) end,
    'players',coalesce((select jsonb_agg(jsonb_build_object(
       'id','seat-'||seat.n, 'name','Player '||seat.n,
       'hero',left(seat.p->'look'->>'characterId',50),
       'look',jsonb_strip_nulls(jsonb_build_object(
         'characterId',left(seat.p->'look'->>'characterId',50),
         'color',left(seat.p->'look'->>'color',20), 'item',left(seat.p->'look'->>'item',20),
         'hair',left(seat.p->'look'->>'hair',20), 'outfit',left(seat.p->'look'->>'outfit',20),
         'face',left(seat.p->'look'->>'face',7))),
       'score',case when g.phase='open' then coalesce((seat.p->>'previous')::int,0)
                    else coalesce((seat.p->>'score')::int,0) end
      ) order by seat.n)
      from jsonb_array_elements(g.players) with ordinality as seat(p,n) where seat.n<=200),'[]'::jsonb)
  )
  from quest_private.room_broadcasts b join public.desk_games g on g.code=b.room_code
  where b.ticket=ticket_id and b.expires>now() and not g.archived
    and g.created>now()-interval '8 hours'
    and g.phase in ('lobby','open','reveal','finished')
$$;
revoke all on function public.quest_room_tv_link(text,boolean,boolean),public.quest_room_watch(uuid) from public,anon,authenticated;
grant execute on function public.quest_room_tv_link(text,boolean,boolean) to authenticated;
grant execute on function public.quest_room_watch(uuid) to anon,authenticated;
-- Legacy six-digit hosted quiz flow also has a separate host-owned ticket.
create table if not exists quest_private.classic_broadcasts (
  game_id uuid primary key references public.games(id) on delete cascade,
  ticket uuid unique not null default gen_random_uuid(),
  show_question boolean not null default false,
  expires timestamptz not null default (now()+interval '8 hours')
);
alter table quest_private.classic_broadcasts enable row level security;
revoke all on quest_private.classic_broadcasts from public,anon,authenticated;
create or replace function public.quest_classic_tv_link(game_uuid uuid,enabled boolean,display_question boolean default false)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare g public.games; result uuid;
begin
  if auth.uid() is null then return null; end if;
  select * into g from public.games where id=game_uuid and host_id=auth.uid() for update;
  if not found then return null; end if;
  if enabled is not true then delete from quest_private.classic_broadcasts where game_id=g.id; return null; end if;
  if g.status='finished' or g.created_at<now()-interval '8 hours' then return null; end if;
  insert into quest_private.classic_broadcasts as b(game_id,expires,show_question)
    values(g.id,least(now()+interval '8 hours',g.created_at+interval '8 hours'),display_question is true)
    on conflict on constraint classic_broadcasts_pkey do update
      set ticket=case when b.expires<=now() then gen_random_uuid() else b.ticket end,expires=excluded.expires,show_question=excluded.show_question;
  select b.ticket into result from quest_private.classic_broadcasts b where b.game_id=g.id;
  return result;
end $$;
create or replace function public.quest_classic_watch(ticket_id uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select jsonb_build_object(
    'title','Live quiz','mode','Classic quiz',
    'phase',case when g.status='playing' then case when g.question_started_at is null
       or now()>=g.question_started_at+make_interval(secs=>q.time_limit) then 'reveal' else 'open' end else g.status end,
    'round',case when g.status='lobby' then 0 else greatest(0,g.current_question_index+1) end,
    'total',(select count(*) from public.questions where quiz_id=g.quiz_id),
    'left',case when g.status='playing' then coalesce(greatest(0,round(extract(epoch from
        (g.question_started_at+make_interval(secs=>q.time_limit)-now()))*1000)),0) else 0 end,
    'paused',false,
    'activity',case when b.show_question and g.status='playing' then jsonb_build_object('kind','Multiple choice','text',left(q.text,500)) end,
    'players',coalesce((select jsonb_agg(jsonb_build_object(
      'id','seat-'||p.n,'name','Player '||p.n,'hero',left(p.character_id,50),
      'look',jsonb_strip_nulls(jsonb_build_object('characterId',left(p.character_id,50),'color',left(p.character_color,20),'item',left(p.character_item,20))),
      'score',greatest(0,case when g.status='playing' and now()<g.question_started_at+make_interval(secs=>q.time_limit)
         then p.score-coalesce((select sum(a.points) from public.answers a where a.player_id=p.id and a.game_id=g.id and a.question_id=q.id),0)
         else p.score end)
      ) order by p.n) from (select pl.*,row_number() over(order by pl.joined_at,pl.id) n from public.players pl where pl.game_id=g.id) p
      where p.n<=200),'[]'::jsonb))
  from quest_private.classic_broadcasts b join public.games g on g.id=b.game_id
  left join public.questions q on q.quiz_id=g.quiz_id and q.position=g.current_question_index+1
  where b.ticket=ticket_id and b.expires>now() and g.created_at>now()-interval '8 hours'
$$;
revoke all on function public.quest_classic_tv_link(uuid,boolean,boolean),public.quest_classic_watch(uuid) from public,anon,authenticated;
grant execute on function public.quest_classic_tv_link(uuid,boolean,boolean) to authenticated;
grant execute on function public.quest_classic_watch(uuid) to anon,authenticated;
-- Existing public duel ticket remains valid. Current public question text requires
-- an explicit per-seat opt-in, with existing authorization checked first.
alter table quest_private.broadcasts add column if not exists show_question boolean not null default false;
create or replace function public.quest_tv_link(player_token uuid,enabled boolean,display_question boolean)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result uuid;
begin
 result:=public.quest_tv_link(player_token,enabled);
 if result is not null then update quest_private.broadcasts set show_question=display_question is true where ticket=result; end if;
 return result;
end $$;
revoke all on function public.quest_tv_link(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.quest_tv_link(uuid,boolean,boolean) to anon,authenticated;
create or replace function public.quest_watch(ticket_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
  'title',e.title,'mode',m.mode,'phase',m.phase,'round',m.round_no+1,
  'total',jsonb_array_length(e.questions),
  'left',greatest(0,round(extract(epoch from (m.deadline-now()))*1000)),
  'players',(select jsonb_agg(jsonb_build_object('name',p->>'name','hero',p->>'hero','score',(p->>'score')::int) order by n)
             from jsonb_array_elements(m.players) with ordinality as seats(p,n)))
 || case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('activity',jsonb_build_object('kind',left(e.questions->m.round_no->>'kind',50),'text',left(e.questions->m.round_no->>'text',500))) else '{}'::jsonb end
 from quest_private.broadcasts b join quest_private.matches m on m.id=b.match_id
 join quest_private.editions e on e.code=m.edition
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where b.ticket=ticket_id and m.expires>now() and m.phase<>'cancelled'
 and (m.phase not in ('waiting','ready') or m.deadline>now())
 and e.access='public' and (e.expires is null or e.expires>now())
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
$$;
commit;
