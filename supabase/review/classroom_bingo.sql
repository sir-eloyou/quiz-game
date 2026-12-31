-- REVIEW ONLY. Additive private-classroom Bingo; no public matchmaking or reward changes.
begin;
set local lock_timeout='4s';
create table classroom_private.bingo_rooms(
 code text primary key references public.desk_games(code) on delete cascade,
 session_id uuid not null default gen_random_uuid() unique,
 cycle integer not null default 0, turn integer not null default 0,
 order_indices integer[] not null default '{}',
 phase text not null default 'idle' check(phase in ('idle','open','reveal','complete')),
 started timestamptz,team_count integer not null default 0,original_questions jsonb
);
create table classroom_private.bingo_seats(
 code text not null references classroom_private.bingo_rooms(code) on delete cascade,
 player uuid not null, card integer[] not null, card2 integer[] not null, card3 integer[],
 extra_user uuid,reward_user uuid,extra_status text not null default 'none' check(extra_status in ('none','reserved','purchased','declined')),
 drawn integer[] not null default '{}',
 draw_log jsonb not null default '{}', won_at timestamptz,
 check(card<>card2 and array_length(card,1)=25 and array_length(card2,1)=25),
 check(card3 is null or (array_length(card3,1)=25 and card3<>card and card3<>card2)),
 primary key(code,player)
);
create table classroom_private.bingo_teams(
 code text not null references classroom_private.bingo_rooms(code) on delete cascade,
 team integer not null,card integer[] not null,drawn integer[] not null default '{}',
 won_at timestamptz,round_log jsonb not null default '{}',primary key(code,team)
);
create table classroom_private.bingo_bonuses(
 session_id uuid not null,player uuid not null,user_id uuid,source_owner uuid not null,
 source_quiz uuid not null,kind text not null check(kind in ('class','public')),
 coins integer not null check(coins=50),awarded_at timestamptz not null default clock_timestamp(),
 primary key(session_id,player)
);
-- Retain purchase receipts even if a room is later deleted. No real-money payment.
create table classroom_private.bingo_purchases(
 session_id uuid not null,player uuid not null,user_id uuid not null,
 cost integer not null check(cost=5),charged_at timestamptz not null default clock_timestamp(),
 primary key(session_id,player)
);
create table classroom_private.bingo_ot_answers(
 code text not null references classroom_private.bingo_rooms(code) on delete cascade,
 cycle integer not null, turn integer not null, player uuid not null,
 correct boolean not null, answer jsonb not null, points integer not null default 0,
 primary key(code,cycle,turn,player)
);
alter table classroom_private.bingo_rooms enable row level security;
alter table classroom_private.bingo_seats enable row level security;
alter table classroom_private.bingo_ot_answers enable row level security;
alter table classroom_private.bingo_purchases enable row level security;
alter table classroom_private.bingo_teams enable row level security;
alter table classroom_private.bingo_bonuses enable row level security;
revoke all on classroom_private.bingo_rooms,classroom_private.bingo_seats,classroom_private.bingo_ot_answers,classroom_private.bingo_purchases,classroom_private.bingo_teams,classroom_private.bingo_bonuses from public,anon,authenticated;

create function classroom_private.bingo_card() returns integer[]
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare result integer[]:=array_fill(0,array[25]); c integer; r integer; col integer[];
begin
 for c in 0..4 loop
  select array_agg(n order by ord) into col from
   (select n,row_number() over(order by random()) ord from generate_series(c*15+1,c*15+15) n) t where ord<=5;
  for r in 1..5 loop result[(r-1)*5+c+1]:=col[r];end loop;
 end loop;
 return result;
end$$;
create function classroom_private.bingo_add_seat(p_code text,p_player uuid) returns void
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare a integer[]; b integer[];
begin
 if exists(select from classroom_private.bingo_seats s where s.code=p_code and s.player=p_player) then return;end if;
 a:=classroom_private.bingo_card();
 loop b:=classroom_private.bingo_card();exit when a<>b;end loop;
 insert into classroom_private.bingo_seats(code,player,card,card2) values(p_code,p_player,a,b) on conflict do nothing;
end$$;
-- Reserve in the lobby; debit only when the host actually starts the casual game.
create function classroom_private.bingo_reserve(p_code text,p_player uuid,p_user uuid,p_cancel boolean)
returns jsonb language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare s classroom_private.bingo_seats; a integer[]; b integer[]; balance integer;
begin
 select * into s from classroom_private.bingo_seats x where x.code=p_code and x.player=p_player for update;
 if not found or p_user is null then raise exception 'Sign in to reserve an extra card';end if;
 if p_cancel then
  if s.extra_status='reserved' and s.extra_user=p_user then
   update classroom_private.bingo_seats set extra_status='none',extra_user=null where code=p_code and player=p_player;
  end if;return 'true';
 end if;
 if s.extra_status='purchased' or s.extra_status='reserved' then
  if s.extra_user is distinct from p_user then raise exception 'Card reserved by another account';end if;return 'true';
 end if;
 select w.coins into balance from quest_rewards_private.wallets w where w.user_id=p_user;
 if coalesce(balance,0)<5 then raise exception 'Not enough Public Coins';end if;
 a:=s.card3;
 if a is null then loop a:=classroom_private.bingo_card();exit when a<>s.card and a<>s.card2;end loop;end if;
 update classroom_private.bingo_seats set card3=a,extra_user=p_user,extra_status='reserved'
 where code=p_code and player=p_player;
 return 'true';
end$$;
create function classroom_private.bingo_settle_extra(p_code text) returns void
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare r record; sid uuid; balance integer;
begin
 select session_id into sid from classroom_private.bingo_rooms where code=p_code;
 for r in select * from classroom_private.bingo_seats s where s.code=p_code and s.extra_status='reserved'
  order by s.extra_user,s.player for update loop
  select w.coins into balance from quest_rewards_private.wallets w where w.user_id=r.extra_user for update;
  if coalesce(balance,0)<5 then
   update classroom_private.bingo_seats set extra_status='declined' where code=p_code and player=r.player;
  else
   insert into classroom_private.bingo_purchases(session_id,player,user_id,cost) values(sid,r.player,r.extra_user,5)
    on conflict do nothing;
   if found then update quest_rewards_private.wallets set coins=coins-5,updated_at=clock_timestamp() where user_id=r.extra_user;end if;
   update classroom_private.bingo_seats set extra_status='purchased' where code=p_code and player=r.player;
  end if;
 end loop;
end$$;
create function classroom_private.bingo_line(card integer[],drawn integer[]) returns boolean
language sql immutable set search_path=pg_catalog,pg_temp as $$
 select coalesce(array_length(card,1)=25 and (
  exists(select from generate_series(0,4) r where not exists(select from generate_series(1,5) c where not card[r*5+c]=any(drawn))) or
  exists(select from generate_series(1,5) c where not exists(select from generate_series(0,4) r where not card[r*5+c]=any(drawn))) or
  not exists(select from generate_series(0,4) i where not card[1+i*6]=any(drawn)) or
  not exists(select from generate_series(0,4) i where not card[5+i*4]=any(drawn))
 ),false)
$$;
create function classroom_private.bingo_draw(p_code text,p_player uuid,p_round text,p_correct boolean) returns void
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare seat classroom_private.bingo_seats; n integer; next_drawn integer[];
begin
 select * into seat from classroom_private.bingo_seats where code=p_code and player=p_player for update;
 if not found or seat.won_at is not null or seat.draw_log ? p_round then return;end if;
 if not coalesce(p_correct,false) then
  update classroom_private.bingo_seats set draw_log=draw_log||jsonb_build_object(p_round,null) where code=p_code and player=p_player;return;
 end if;
 select x into n from generate_series(1,75) x where not x=any(seat.drawn) order by random() limit 1;
 if n is null then return;end if;
 next_drawn:=array_append(seat.drawn,n);
 update classroom_private.bingo_seats set drawn=next_drawn,draw_log=draw_log||jsonb_build_object(p_round,n),
  won_at=case when classroom_private.bingo_line(seat.card,next_drawn) or classroom_private.bingo_line(seat.card2,next_drawn)
   or (seat.extra_status='purchased' and classroom_private.bingo_line(seat.card3,next_drawn)) then clock_timestamp() end
 where code=p_code and player=p_player;
end$$;
-- A team earns at most one draw per revealed round, once at least half
-- of its joined members answered correctly. Never use client-supplied totals.
create function classroom_private.bingo_team_reveal(p_code text,p_round text,p_idx integer,p_cycle integer default 0)
returns void language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare g public.desk_games;t record;total integer;correct integer;n integer;nums integer[];won boolean;
begin
 select * into g from public.desk_games where code=p_code;
 for t in select * from classroom_private.bingo_teams where code=p_code order by team for update loop
  if t.round_log ? p_round then continue;end if;
  select count(*),count(*) filter(where case when p_cycle=0 then p->'answers'->p_idx::text->>'correct'='true'
     else exists(select from classroom_private.bingo_ot_answers a where a.code=p_code and a.cycle=p_cycle
       and a.turn=p_idx and a.player::text=p->>'id' and a.correct) end)
   into total,correct from jsonb_array_elements(g.players) p where (p->>'team')::integer=t.team;
  n:=null;nums:=t.drawn;won:=false;
  if total>0 and correct*2>=total and t.won_at is null then
   select x into n from generate_series(1,75) x where not x=any(nums) order by random() limit 1;
   if n is not null then nums:=array_append(nums,n);won:=classroom_private.bingo_line(t.card,nums);end if;
  end if;
  update classroom_private.bingo_teams set drawn=nums,round_log=round_log||jsonb_build_object(p_round,n),
   won_at=case when won then clock_timestamp() else won_at end where code=p_code and team=t.team;
  if won then
   update classroom_private.bingo_seats s set won_at=clock_timestamp() where s.code=p_code and s.won_at is null
    and s.player in(select (p->>'id')::uuid from jsonb_array_elements(g.players) p where (p->>'team')::integer=t.team);
  end if;
 end loop;
end$$;
-- Pay once per verified participating winner, only after the room finishes.
-- Classroom-host quizzes and public-library source quizzes use different IDs.
-- Match the complete question/choice/answer content, not a title or a guessed ID.
create function classroom_private.bingo_quiz_signature(qs jsonb) returns jsonb
language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare q jsonb; opts jsonb; correct text; choices jsonb; result jsonb:='[]'; k text;
begin
 if jsonb_typeof(qs) is distinct from 'array' or jsonb_array_length(qs)<1 then return null;end if;
 for q in select value from jsonb_array_elements(qs) loop
  if q->>'kind' is distinct from 'Multiple choice' or jsonb_typeof(q->'key') is distinct from 'array'
   or jsonb_array_length(q->'key')<>1 or jsonb_typeof(q->'options') is distinct from 'array'
   or jsonb_array_length(q->'options') not between 2 and 6 or coalesce(btrim(q->>'text'),'')='' then return null;end if;
  k:=q->'key'->>0;
  select count(*)::text into correct from jsonb_array_elements(q->'options') o where o->>'id'=k;
  if correct<>'1' then return null;end if;
  select jsonb_agg(lower(regexp_replace(btrim(o->>'text'),'[[:space:]]+',' ','g'))
    order by lower(regexp_replace(btrim(o->>'text'),'[[:space:]]+',' ','g'))),
   min(case when o->>'id'=k then lower(regexp_replace(btrim(o->>'text'),'[[:space:]]+',' ','g')) end)
   into choices,correct from jsonb_array_elements(q->'options') o;
  if correct is null or exists(select from jsonb_array_elements(q->'options') o where coalesce(btrim(o->>'text'),'')='') then return null;end if;
  result:=result||jsonb_build_array(jsonb_build_object('text',lower(regexp_replace(btrim(q->>'text'),'[[:space:]]+',' ','g')),
   'choices',choices,'correct',correct));
 end loop;
 return result;
end$$;
-- Class coins stay in the class wallet; public coins require an authenticated
-- seat, an approved public edition, and the shared public reward limits.
create function classroom_private.bingo_settle_bonus(p_code text) returns void
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare g public.desk_games; sid uuid;r record; inserted integer; balance integer;
 creator uuid;source_id uuid; t timestamptz:=clock_timestamp();day date:=(t at time zone 'Asia/Manila')::date;
 graded_count integer;qualified_accounts integer;
begin
 select * into g from public.desk_games where code=p_code and phase='finished';
 if not found then return;end if;
 select session_id into sid from classroom_private.bingo_rooms where code=p_code;
 select count(*) into graded_count from jsonb_array_elements(g.quiz->'questions') q
  where q->>'kind' not in ('Poll','Word cloud') and coalesce(q->>'skipped','false')<>'true';
 if g.guest_room then
  select count(distinct s.reward_user) into qualified_accounts
   from classroom_private.bingo_seats s
   join lateral jsonb_array_elements(g.players) p on p->>'id'=s.player::text
   join auth.users u on u.id=s.reward_user and u.email_confirmed_at is not null and u.deleted_at is null
     and (u.banned_until is null or u.banned_until<=t)
   where s.code=p_code and graded_count>=5
    and (select count(*) from jsonb_each(p->'answers') a where a.value->>'correct' is not null)>=((graded_count*3+3)/4)
    and (select count(*) from jsonb_each(p->'answers') a where a.value->>'correct'='true')>=3;
 end if;
 for r in select s.player,s.reward_user,p from classroom_private.bingo_seats s
  join lateral jsonb_array_elements(g.players) p on p->>'id'=s.player::text
  where s.code=p_code and s.won_at is not null and
   (exists(select from jsonb_each(p->'answers') a where a.value->>'correct' is not null) or
    exists(select from classroom_private.bingo_ot_answers a where a.code=p_code and a.player=s.player))
  order by s.reward_user nulls last,p->>'student',s.player
 loop
  if not g.guest_room then
   insert into classroom_private.bingo_bonuses(session_id,player,source_owner,source_quiz,kind,coins)
    values(sid,r.player,g.owner,(g.quiz->>'id')::uuid,'class',50) on conflict do nothing;
   get diagnostics inserted=row_count;
   if inserted=1 then
    update public.desk_pins set coins=coins+50 where owner=g.owner and class_id=(g.roster->>'id')::uuid and student=r.p->>'student';
    if not found then raise exception 'Verified class wallet missing';end if;
   end if;
  elsif g.quiz->>'bingoCasual'='true' and r.reward_user is not null then
   if coalesce(qualified_accounts,0)<2 or
     (select count(*) from jsonb_each(r.p->'answers') a where a.value->>'correct' is not null)<((graded_count*3+3)/4) or
     (select count(*) from jsonb_each(r.p->'answers') a where a.value->>'correct'='true')<3 then continue;end if;
   if exists(select from classroom_private.bingo_bonuses b where b.session_id=sid and b.player=r.player) then continue;end if;
   select e.owner,e.quiz_id into creator,source_id from quest_private.editions e
    where e.access='public' and (e.expires is null or e.expires>t) and (
     e.code::text=g.quiz->>'bingoPublicEdition' or
     (g.quiz->>'bingoPublicEdition' is null and e.owner=g.owner
      and classroom_private.bingo_quiz_signature(e.questions) is not null
      and classroom_private.bingo_quiz_signature(e.questions)=classroom_private.bingo_quiz_signature(g.quiz->'questions')))
    order by e.created,e.quiz_id limit 1;
   if not found then continue;end if;
   perform 1 from auth.users u where u.id=r.reward_user and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=t);
   if not found then continue;end if;
   insert into quest_rewards_private.wallets(user_id) values(r.reward_user) on conflict do nothing;
   perform 1 from quest_rewards_private.wallets w where w.user_id=r.reward_user for update;
   if (select count(*) from quest_rewards_private.results x where x.user_id=r.reward_user and x.earned_day=day and x.status='earned')
      +(select count(*) from classroom_private.bingo_bonuses b where b.user_id=r.reward_user and b.kind='public'
         and (b.awarded_at at time zone 'Asia/Manila')::date=day)>=6 then continue;end if;
   if exists(select from quest_rewards_private.results x where x.user_id=r.reward_user and x.status='earned' and x.settled_at>t-interval '5 minutes')
    or exists(select from classroom_private.bingo_bonuses b where b.user_id=r.reward_user and b.kind='public' and b.awarded_at>t-interval '5 minutes')
    then continue;end if;
   insert into quest_rewards_private.quiz_awards as a(user_id,source_owner,source_quiz,earned_count,last_earned_at)
    values(r.reward_user,creator,source_id,1,t)
    on conflict(user_id,source_owner,source_quiz) do update set earned_count=a.earned_count+1,last_earned_at=t
     where a.earned_count<5 and a.last_earned_at<=t-interval '168 hours';
   if not found then continue;end if;
   insert into classroom_private.bingo_bonuses(session_id,player,user_id,source_owner,source_quiz,kind,coins)
    values(sid,r.player,r.reward_user,creator,source_id,'public',50);
   update quest_rewards_private.wallets set coins=coins+50,updated_at=t where user_id=r.reward_user;
  end if;
 end loop;
end$$;

create function classroom_private.bingo_dispatch(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 result jsonb; g public.desk_games; room classroom_private.bingo_rooms; seat classroom_private.bingo_seats;
 edition quest_private.editions; v_code text;
 uid uuid:=auth.uid(); tok text:=args->>'token'; v_player jsonb; pid uuid; q jsonb; safe jsonb;
 otans classroom_private.bingo_ot_answers; r integer; n integer; seconds integer; elapsed bigint;
 good boolean; board jsonb; win jsonb; personal jsonb; active boolean;
begin
 if op='host_public_bingo' then
  if uid is null or student_identity_private.current_user_id() is distinct from uid then raise exception 'Sign in to host';end if;
  if coalesce(args->>'teams','0') not in ('0','2','3','4') then raise exception 'Choose 0 or 2 to 4 teams';end if;
  r:=coalesce((args->>'teams')::integer,0);
  select * into edition from quest_private.editions e where e.code=(args->>'edition')::uuid
   and e.access='public' and (e.expires is null or e.expires>clock_timestamp());
  if not found or jsonb_typeof(edition.questions) is distinct from 'array' or jsonb_array_length(edition.questions) not between 1 and 100
   then raise exception 'Public quiz unavailable';end if;
  if exists(select from jsonb_array_elements(edition.questions) x where
   coalesce(x->>'kind','') not in ('Multiple choice','Multiple select','True / false','Type answer')
   or jsonb_typeof(x->'key') is distinct from 'array' or jsonb_array_length(x->'key')<1
   or coalesce(btrim(x->>'text'),'')='' or coalesce((x->>'seconds')::integer,0) not between 5 and 120)
   then raise exception 'This public quiz contains unsupported questions';end if;
  loop
   v_code:=(1000000+floor(random()*9000000))::int::text;
   insert into public.desk_games(code,owner,quiz,roster,guest_room)
    values(v_code,uid,jsonb_build_object('id',edition.quiz_id,'title',edition.title,'questions',edition.questions,
      'speed',true,'bonus',false,'shuffle',false,'mix',false,'teamCount',r,'bingo',true,'bingoCasual',true,
      'bingoPublicEdition',edition.code),jsonb_build_object('id',gen_random_uuid(),'name','Public Bingo','students','[]'::jsonb),true)
    on conflict do nothing;
   exit when found;
  end loop;
  insert into classroom_private.bingo_rooms(code,team_count) values(v_code,r);
  if r>0 then
   for n in 0..r-1 loop
    loop q:=to_jsonb(classroom_private.bingo_card());exit when not exists(
     select from classroom_private.bingo_teams where code=v_code and card=Array(select jsonb_array_elements_text(q)::integer));end loop;
    insert into classroom_private.bingo_teams(code,team,card) values(v_code,n,Array(select jsonb_array_elements_text(q)::integer));
   end loop;
  end if;
  return to_jsonb(v_code);
 end if;
 if op='host_unified' and args->>'mode'='bingo' then
  if coalesce(args->>'bingoTeams','0') not in ('0','2','3','4') then raise exception 'Choose 2 to 4 teams';end if;
  r:=coalesce((args->>'bingoTeams')::integer,0);
  if r>0 and args->'bingoCasual'='true'::jsonb then raise exception 'Extra cards are individual only';end if;
  if args->'bingoCasual'='true'::jsonb and args->>'classId' is not null then raise exception 'Casual Bingo cannot use a graded class';end if;
  result:=classroom_private.run(op,jsonb_set(args||jsonb_build_object('teams',r),'{mode}','"classic"'));
  if jsonb_typeof(result)<>'string' then return result;end if;
  update public.desk_games set quiz=quiz||jsonb_build_object('bingo',true,'bingoCasual',coalesce(args->'bingoCasual'='true'::jsonb,false)) where code=result#>>'{}' and owner=uid;
  if not found then raise exception 'Lobby unavailable';end if;
  insert into classroom_private.bingo_rooms(code,team_count) values(result#>>'{}',r);
  if r>0 then
   for n in 0..r-1 loop
    loop q:=to_jsonb(classroom_private.bingo_card());exit when not exists(
     select from classroom_private.bingo_teams where code=result#>>'{}' and card=Array(select jsonb_array_elements_text(q)::integer));end loop;
    insert into classroom_private.bingo_teams(code,team,card)
     values(result#>>'{}',n,Array(select jsonb_array_elements_text(q)::integer));
   end loop;
  end if;
  return result;
 end if;
 select * into room from classroom_private.bingo_rooms where code=args->>'code';
 if not found then return classroom_private.run(op,args);end if;
 -- All mutating actions serialize on the original room row, as the base game does.
 if op<>'state' then
  select * into g from public.desk_games where code=room.code for update;
  select * into room from classroom_private.bingo_rooms where code=room.code for update;
 else select * into g from public.desk_games where code=room.code;end if;
 if g.code is null then raise exception 'Room not found';end if;
 if op='skip' then raise exception 'Bingo rounds cannot be skipped after draws are recorded';end if;
 select value into v_player from jsonb_array_elements(g.players) where value->>'token'=tok;
 if v_player is not null then pid:=(v_player->>'id')::uuid;end if;
 if op in ('bingo_reserve','bingo_unreserve') then
  if room.team_count<>0 or uid is null or student_identity_private.current_user_id() is distinct from uid or pid is null
   or g.phase<>'lobby' or g.quiz->>'bingoCasual' is distinct from 'true' then raise exception 'Casual lobby and signed-in player required';end if;
  return classroom_private.bingo_reserve(g.code,pid,uid,op='bingo_unreserve');
 end if;
 if op='bingo_ot_start' then
  if uid is null or uid<>g.owner or tok is not null or g.phase<>'finished' or room.cycle>0 or room.phase in ('open','reveal')
   or exists(select from classroom_private.bingo_seats where code=g.code and won_at is not null)
  then raise exception 'Overtime unavailable';end if;
  n:=jsonb_array_length(g.quiz->'questions');if n<1 then raise exception 'No questions';end if;
  update classroom_private.bingo_rooms set cycle=cycle+1,turn=0,
   order_indices=array(select x from generate_series(0,n-1) x order by random()),
   phase='open',started=clock_timestamp() where code=g.code;
  return 'true';
 end if;
 if op='bingo_ot_finish' then
  if uid is null or uid<>g.owner or tok is not null or room.phase not in ('open','reveal') then raise exception 'Host required';end if;
  if room.phase='open' and exists(select from classroom_private.bingo_seats where code=g.code and won_at is not null)
   then raise exception 'Reveal the winning round before finishing';end if;
  update classroom_private.bingo_rooms set phase='complete' where code=g.code;
  perform classroom_private.bingo_settle_bonus(g.code);return 'true';
 end if;
 active:=room.phase in ('open','reveal');
 if active then
  n:=coalesce(array_length(room.order_indices,1),0);
  if n<1 then raise exception 'Invalid overtime';end if;
  q:=g.quiz->'questions'->(room.order_indices[room.turn+1]);
  seconds:=greatest(5,least(120,coalesce((q->>'seconds')::integer,30)));
  elapsed:=greatest(0,floor(extract(epoch from clock_timestamp()-room.started)*1000)::bigint);
  if op='answer' then
   if pid is null or room.phase<>'open' or (args->>'idx')::integer is distinct from room.turn or elapsed>=seconds*1000
    or jsonb_typeof(args->'answer') is distinct from 'array' or jsonb_array_length(args->'answer') not between 1 and 6
    or length((args->'answer')::text)>1500 then raise exception 'Overtime round closed';end if;
   good:=public.desk_correct(q,args->'answer');
   insert into classroom_private.bingo_ot_answers(code,cycle,turn,player,correct,answer,points)
    values(g.code,room.cycle,room.turn,pid,good,args->'answer',
      case when good then greatest(0,coalesce((q->>'points')::integer,100)) else 0 end) on conflict do nothing;
   if found and room.team_count=0 then perform classroom_private.bingo_draw(g.code,pid,'ot:'||room.cycle||':'||room.turn,good);end if;
   return 'true';
  elsif op='advance' then
   if uid is null or uid<>g.owner or tok is not null or args->>'phase' is distinct from room.phase
    or (args->>'idx')::integer is distinct from room.turn then raise exception 'Refresh the overtime round';end if;
   if room.phase='open' then
    update classroom_private.bingo_rooms set phase='reveal' where code=g.code;
    if room.team_count>0 then perform classroom_private.bingo_team_reveal(g.code,'ot:'||room.cycle||':'||room.turn,room.turn,room.cycle);end if;
   elsif room.turn+1>=n or exists(select from classroom_private.bingo_seats where code=g.code and won_at is not null) then
    update classroom_private.bingo_rooms set phase='complete' where code=g.code;
    perform classroom_private.bingo_settle_bonus(g.code);
   else update classroom_private.bingo_rooms set phase='open',turn=turn+1,started=clock_timestamp() where code=g.code;end if;
   return 'true';
  elsif op not in ('state','room_kind') then
   -- The base game has already ended. Do not permit grade-affecting actions.
   raise exception 'Overtime action unavailable';
  end if;
 end if;
 -- End after the first winning round, but only after everyone had the same
 -- opportunity to answer. Preserve the original snapshot privately; the
 -- finished game's unused questions are marked skipped for grade accuracy.
 if op in ('advance','auto_tick') and g.phase='reveal' and uid=g.owner and tok is null
  and args->>'phase'='reveal' and (args->>'idx')::integer=g.idx
  and exists(select from classroom_private.bingo_seats where code=g.code and won_at is not null) then
  update classroom_private.bingo_rooms set original_questions=g.quiz->'questions'
   where code=g.code and original_questions is null;
  update public.desk_games set quiz=jsonb_set(quiz,'{questions}',(
   select jsonb_agg(case when ord>g.idx+1 then x||'{"skipped":true}'::jsonb else x end order by ord)
    from jsonb_array_elements(g.quiz->'questions') with ordinality a(x,ord))) where code=g.code;
  -- The base engine finishes at the last index; the full quiz snapshot is
  -- retained above and the original index restored after its finish path.
  update public.desk_games set idx=jsonb_array_length(g.quiz->'questions')-1 where code=g.code;
  result:=classroom_private.run(op,(args-'lobbySnapshot')||jsonb_build_object('idx',jsonb_array_length(g.quiz->'questions')-1));
  update public.desk_games set idx=g.idx where code=g.code;
  if result='true'::jsonb then perform classroom_private.bingo_settle_bonus(g.code);end if;
  return result;
 end if;
 result:=classroom_private.run(op,case when op='state' then args-'lobbySnapshot' else args end);
 if op in ('advance','auto_tick') and result='true'::jsonb then
  if g.phase='open' and room.team_count>0 then
   perform 1 from public.desk_games d where d.code=g.code and d.phase='reveal';
   if found then perform classroom_private.bingo_team_reveal(g.code,'main:'||g.idx,g.idx);end if;
  end if;
  if g.phase='reveal' then perform classroom_private.bingo_settle_bonus(g.code);end if;
 end if;
 if op='advance' and g.phase='lobby' and result='true'::jsonb then
  perform 1 from public.desk_games d where d.code=g.code and d.phase='open';
  if found then perform classroom_private.bingo_settle_extra(g.code);end if;
 end if;
 if op='join' and jsonb_typeof(result)='string' then
  select value into v_player from jsonb_array_elements(g.players) where value->>'token'=result#>>'{}';
  -- The join changed g.players; reload after the base function.
  if v_player is null then
   select value into v_player from public.desk_games d cross join lateral jsonb_array_elements(d.players)
    where d.code=g.code and value->>'token'=result#>>'{}';
  end if;
  if v_player is not null then
   perform classroom_private.bingo_add_seat(g.code,(v_player->>'id')::uuid);
   if uid is not null and student_identity_private.current_user_id()=uid then
    update classroom_private.bingo_seats bs set reward_user=uid where bs.code=g.code and bs.player=(v_player->>'id')::uuid;
   end if;
  end if;
 elsif op='answer' and result='true'::jsonb and pid is not null then
  select * into g from public.desk_games where code=room.code;
  select value into v_player from jsonb_array_elements(g.players) where value->>'id'=pid::text;
  if room.team_count=0 and v_player->'answers'->g.idx::text->>'correct'='true' then
   perform classroom_private.bingo_draw(g.code,pid,'main:'||g.idx,true);
  elsif room.team_count=0 and v_player->'answers' ? g.idx::text then
   perform classroom_private.bingo_draw(g.code,pid,'main:'||g.idx,false);
  end if;
 end if;
 if op<>'state' then return result;end if;
 -- Only after the base engine has authenticated this host or seat may a card be returned.
 if active then
  safe:=q-'key'-'note'-'options'||jsonb_build_object('options',coalesce((select jsonb_agg(o-'match') from jsonb_array_elements(q->'options') o),'[]'));
  if room.phase='reveal' then safe:=q;end if;
  select coalesce(jsonb_agg(p-'last'||jsonb_build_object(
    'answered',exists(select from classroom_private.bingo_ot_answers a where a.code=g.code and a.cycle=room.cycle and a.turn=room.turn and a.player=(p->>'id')::uuid),
    'last',case when room.phase='reveal' then (select jsonb_build_object('correct',a.correct,'points',a.points,
       'value',case when result->>'host'='true' or p->>'id'=pid::text then a.answer end)
       from classroom_private.bingo_ot_answers a where a.code=g.code and a.cycle=room.cycle and a.turn=room.turn and a.player=(p->>'id')::uuid) end
   )),'[]') into board from jsonb_array_elements(result->'board') p;
  result:=result||jsonb_build_object('phase',room.phase,'idx',room.turn,'total',n,'left',greatest(0,seconds*1000-elapsed),
    'q',safe,'board',board,'autoNext',false,'autoReady',false,'paused',false);
 end if;
 -- Overtime points are leaderboard-only. Do not modify the saved classroom
 -- grade or expose the current round's results before reveal.
 if room.cycle>0 then
  select coalesce(jsonb_agg(p||jsonb_build_object(
    'score',coalesce((p->>'score')::integer,0)+coalesce((
      select sum(a.points) from classroom_private.bingo_ot_answers a
      where a.code=g.code and a.player::text=p->>'id'
       and (not active or a.cycle<room.cycle or a.turn<room.turn or room.phase='reveal')),0),
    'previous',coalesce((p->>'score')::integer,0)+coalesce((
      select sum(a.points) from classroom_private.bingo_ot_answers a
      where a.code=g.code and a.player::text=p->>'id'
       and (not active or a.cycle<room.cycle or a.turn<room.turn)),0)
  )),'[]') into board from jsonb_array_elements(result->'board') p;
  result:=result||jsonb_build_object('board',board);
 end if;
 if pid is not null then select * into seat from classroom_private.bingo_seats bs where bs.code=g.code and bs.player=pid;end if;
 if seat.player is not null then
  personal:=jsonb_build_object('cards',case when seat.extra_status in ('reserved','purchased') and seat.card3 is not null
    then jsonb_build_array(seat.card,seat.card2,seat.card3) else jsonb_build_array(seat.card,seat.card2) end,
    'extraStatus',seat.extra_status,'drawn',seat.drawn,'won',seat.won_at is not null,
    'lastDraw',seat.draw_log->(case when active then 'ot:'||room.cycle||':'||room.turn else 'main:'||g.idx end));
  if room.team_count>0 then
   select personal||jsonb_build_object('cards',jsonb_build_array(t.card),'drawn',t.drawn,
     'lastDraw',t.round_log->(case when active then 'ot:'||room.cycle||':'||room.turn else 'main:'||g.idx end),
     'team',(p->>'team')::integer)
    into personal from classroom_private.bingo_teams t
    cross join lateral jsonb_array_elements(g.players) p
    where t.code=g.code and p->>'id'=pid::text and t.team=(p->>'team')::integer;
  end if;
  personal:=personal||jsonb_build_object('bonusAwarded',exists(select from classroom_private.bingo_bonuses b
    where b.session_id=room.session_id and b.player=pid),
    'won',seat.won_at is not null and g.phase<>'open' and room.phase<>'open');
 end if;
 if (case when active then room.phase='reveal' else g.phase<>'open' end) then
  select coalesce(jsonb_agg(p->>'name' order by s.won_at),'[]') into win
  from classroom_private.bingo_seats s join lateral jsonb_array_elements(g.players) p on p->>'id'=s.player::text
  where s.code=g.code and s.won_at is not null;
  if room.team_count>0 then
   select coalesce(jsonb_agg('Team '||(team+1) order by team),'[]') into win
    from classroom_private.bingo_teams where code=g.code and won_at is not null;
  end if;
 end if;
 return result||jsonb_build_object('bingo',jsonb_build_object('seat',personal,'winners',coalesce(win,'[]'),
   'overtime',active,'cycle',room.cycle,'teamCount',room.team_count,'winnerBonus',50,'casual',coalesce(g.quiz->>'bingoCasual'='true',false),
   'canReserve',room.team_count=0 and coalesce(g.quiz->>'bingoCasual'='true',false) and g.phase='lobby' and uid is not null
      and student_identity_private.current_user_id()=uid and pid is not null,
   'extraCost',5,'canOvertime',g.phase='finished' and not active
   and room.cycle=0 and not exists(select from classroom_private.bingo_seats where code=g.code and won_at is not null),
   'leaders',coalesce((select jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name',
      'points',coalesce((select (v->>'score')::integer from jsonb_array_elements(result->'board') v
        where v->>'id'=p->>'id'),0),
      'correct', (select count(*) from jsonb_each(p->'answers') a
        where a.value->>'correct'='true' and (g.phase<>'open' or a.key<>g.idx::text))
       +(select count(*) from classroom_private.bingo_ot_answers a where a.code=g.code
         and a.player::text=p->>'id' and a.correct
         and (not active or a.cycle<room.cycle or a.turn<room.turn or room.phase='reveal'))
   )) from jsonb_array_elements(g.players) p),'[]')));
end$$;
-- Linked learners must pass the existing identity, roster and PIN-version checks
-- before the private seat token is used internally. Never return that token.
create function classroom_private.bingo_linked_dispatch(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare base jsonb; verified jsonb; token text; pid uuid; room_code text:=args->>'code'; scope jsonb;
begin
 if not exists(select from classroom_private.bingo_rooms b where b.code=room_code) then
  return student_identity_private.linked_room_request(op,args);
 end if;
 if op='join' then
  base:=student_identity_private.linked_room_request(op,args);
  if base->>'ok'='true' then
   perform classroom_private.bingo_add_seat(room_code,(base->>'seatId')::uuid);
  end if;
  return base;
 end if;
 if op not in ('state','answer','bingo_reserve','bingo_unreserve') then return student_identity_private.linked_room_request(op,args);end if;
 scope:=jsonb_build_object('code',room_code,'linkId',args->'linkId');
 verified:=student_identity_private.linked_room_request('state',scope);
 if verified?'error' or verified->>'mine' is null then return coalesce(verified,'{"error":"Linked classroom unavailable"}'::jsonb);end if;
 pid:=(verified->>'mine')::uuid;
 select p->>'token' into token from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
 where g.code=room_code and p->>'id'=pid::text;
 if token is null then return '{"error":"Linked classroom unavailable"}'::jsonb;end if;
 if op='state' then return classroom_private.bingo_dispatch('state',jsonb_build_object('code',room_code,'token',token));end if;
 if op in ('bingo_reserve','bingo_unreserve') then return classroom_private.bingo_dispatch(op,jsonb_build_object('code',room_code,'token',token));end if;
 return classroom_private.bingo_dispatch('answer',jsonb_build_object('code',room_code,'token',token,'idx',args->'idx','answer',args->'answer'));
end$$;
revoke all on function classroom_private.bingo_linked_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function classroom_private.bingo_linked_dispatch(text,jsonb) to authenticated;
do $guard$ begin
 if to_regprocedure('public.quest_linked_room(text,jsonb)') is not null
  and to_regprocedure('student_identity_private.linked_room_request(text,jsonb)') is not null then
  execute $sql$create or replace function public.quest_linked_room(op text,args jsonb) returns jsonb
   language sql security invoker set search_path=pg_catalog,pg_temp
   as $body$select classroom_private.bingo_linked_dispatch(op,args)$body$$sql$;
 end if;
end$guard$;
-- Public Bingo bonuses share the existing public daily and five-minute
-- limits. Refuse deployment unless the lifetime-quiz policy is installed.
do $policy$
declare d text; needle text;
begin
 if to_regclass('quest_rewards_private.quiz_awards') is null or
    to_regprocedure('quest_rewards_private.settle(text,uuid)') is null then
  raise exception 'Install and verify public lifetime reward policy first';end if;
 d:=pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure);
 if position('quiz_awards' in d)=0 then raise exception 'Public lifetime policy missing';end if;
 needle:='select count(*) into earned from quest_rewards_private.results x where x.user_id=r.uid and x.earned_day=day and x.status=''earned'';';
 if array_length(string_to_array(d,needle),1) is distinct from 2 then raise exception 'Unexpected public daily policy';end if;
 d:=replace(d,needle,'select (select count(*) from quest_rewards_private.results x where x.user_id=r.uid and x.earned_day=day and x.status=''earned'')+(select count(*) from classroom_private.bingo_bonuses b where b.user_id=r.uid and b.kind=''public'' and (b.awarded_at at time zone ''Asia/Manila'')::date=day) into earned;');
 needle:='select max(x.settled_at) into last_earned from quest_rewards_private.results x where x.user_id=r.uid and x.status=''earned'';';
 if array_length(string_to_array(d,needle),1) is distinct from 2 then raise exception 'Unexpected public cooldown policy';end if;
 d:=replace(d,needle,'select greatest((select max(x.settled_at) from quest_rewards_private.results x where x.user_id=r.uid and x.status=''earned''),(select max(b.awarded_at) from classroom_private.bingo_bonuses b where b.user_id=r.uid and b.kind=''public'')) into last_earned;');
 execute d;
end$policy$;
revoke all on function classroom_private.bingo_reserve(text,uuid,uuid,boolean),classroom_private.bingo_settle_extra(text),
 classroom_private.bingo_card(),classroom_private.bingo_add_seat(text,uuid),classroom_private.bingo_line(integer[],integer[]),
 classroom_private.bingo_team_reveal(text,text,integer,integer),classroom_private.bingo_settle_bonus(text),
 classroom_private.bingo_quiz_signature(jsonb),
 classroom_private.bingo_draw(text,uuid,text,boolean),classroom_private.bingo_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function classroom_private.bingo_dispatch(text,jsonb) to anon,authenticated;
-- Preserve the public signature; the dispatcher delegates every non-Bingo action unchanged.
create or replace function public.classroom(op text,args jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select case when op='progress' then classroom_private.student_progress(args)
   else classroom_private.bingo_dispatch(op,args) end
$$;
revoke all on function public.classroom(text,jsonb) from public;
grant execute on function public.classroom(text,jsonb) to authenticated,anon;
commit;
