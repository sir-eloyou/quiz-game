-- REVIEW ONLY. Separate public account wallet with server-confirmed match settlement.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create schema quest_rewards_private;
revoke all on schema quest_rewards_private from public,anon,authenticated;
create table quest_rewards_private.wallets(
 user_id uuid primary key references auth.users(id) on delete cascade,
 xp integer not null default 0 check(xp>=0),coins integer not null default 0 check(coins>=0),
 unlocked text[] not null default '{}',equipped text,
 updated_at timestamptz not null default clock_timestamp()
);
create table quest_rewards_private.rounds(
 match_kind text not null check(match_kind in ('duel','group')),match_id uuid not null,edition uuid not null,
 seat smallint not null check(seat between 0 and 49),round_no smallint not null check(round_no between 0 and 99),
 user_id uuid not null references auth.users(id) on delete cascade,session_id uuid not null references auth.sessions(id) on delete cascade,correct boolean not null,accepted_at timestamptz not null default clock_timestamp(),
 primary key(match_kind,match_id,seat,round_no)
);
create index public_reward_round_expiry on quest_rewards_private.rounds(accepted_at);
create table quest_rewards_private.settlements(
 match_kind text not null check(match_kind in ('duel','group')),match_id uuid not null,settled_at timestamptz not null,
 primary key(match_kind,match_id)
);
create index public_reward_settlement_expiry on quest_rewards_private.settlements(settled_at);
create table quest_rewards_private.results(
 match_kind text not null check(match_kind in ('duel','group')),match_id uuid not null,edition uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 status text not null check(status in ('earned','not_eligible','need_signed_players','daily_cap','edition_cap','cooldown')),
 xp integer not null check(xp in (0,20)),coins integer not null check(coins in (0,5)),
 settled_at timestamptz not null,earned_day date not null,
 primary key(match_kind,match_id,user_id),check((status='earned' and xp=20 and coins=5) or (status<>'earned' and xp=0 and coins=0))
);
create unique index public_reward_one_edition_per_day on quest_rewards_private.results(user_id,edition,earned_day) where status='earned';
create index public_reward_user_day on quest_rewards_private.results(user_id,earned_day,settled_at desc) where status='earned';
create index public_reward_last_award on quest_rewards_private.results(user_id,settled_at desc) where status='earned';
create index public_reward_denied_expiry on quest_rewards_private.results(settled_at) where status<>'earned';
create table quest_rewards_private.limits(user_id uuid primary key references auth.users(id) on delete cascade,until_at timestamptz not null,hits integer not null);
create table quest_rewards_private.maintenance(singleton boolean primary key default true check(singleton),last_pruned timestamptz not null);
insert into quest_rewards_private.maintenance values(true,clock_timestamp());
alter table quest_rewards_private.maintenance enable row level security;
alter table quest_rewards_private.wallets enable row level security;
alter table quest_rewards_private.rounds enable row level security;
alter table quest_rewards_private.settlements enable row level security;
alter table quest_rewards_private.results enable row level security;
alter table quest_rewards_private.limits enable row level security;
revoke all on all tables in schema quest_rewards_private from public,anon,authenticated;

-- Only existing validated public heroes, class-independent public ownership.
create function quest_rewards_private.hero_cost(hero text) returns integer language sql immutable set search_path=pg_catalog,pg_temp as $h$
 select classroom_private.hero_shop_cost(jsonb_build_object('characterId',hero,'color','blue','item','none'))
$h$;
create function quest_rewards_private.hero_allowed(uid uuid,hero text) returns boolean language plpgsql set search_path=pg_catalog,pg_temp as $h$
declare cost integer:=quest_rewards_private.hero_cost(hero); actual uuid:=student_identity_private.current_user_id();
begin
 if cost is null then return false;end if;
 if uid is not null and actual is distinct from uid then return false;end if;
 return cost=0 or (uid is not null and exists(select 1 from quest_rewards_private.wallets w where w.user_id=uid and hero=any(w.unlocked)));
end $h$;

-- Called ONLY from the existing server's accepted-answer branch, after seat ownership and validation.
-- No answer text, nickname, raw seat token, or class data is recorded.
create function quest_rewards_private.record_round(kind text,match_id uuid,edition uuid,seat integer,round_no integer,uid uuid,correct boolean) returns void
language plpgsql set search_path=pg_catalog,pg_temp as $h$
begin
 if uid is null or student_identity_private.current_user_id() is distinct from uid then return;end if;
 insert into quest_rewards_private.rounds(match_kind,match_id,edition,seat,round_no,user_id,session_id,correct)
 values(kind,match_id,edition,seat,round_no,uid,(auth.jwt()->>'session_id')::uuid,correct) on conflict do nothing;
end $h$;
create function quest_rewards_private.prune() returns void language plpgsql set search_path=pg_catalog,pg_temp as $h$
begin
 update quest_rewards_private.maintenance set last_pruned=clock_timestamp() where singleton and last_pruned<clock_timestamp()-interval '5 minutes';
 if not found then return;end if;
 delete from quest_rewards_private.rounds r where r.ctid in(select q.ctid from quest_rewards_private.rounds q where q.accepted_at<clock_timestamp()-interval '48 hours' limit 200);
 delete from quest_rewards_private.results r where r.ctid in(select q.ctid from quest_rewards_private.results q where q.status<>'earned' and q.settled_at<clock_timestamp()-interval '7 days' limit 100);
 delete from quest_rewards_private.settlements s where s.ctid in(select q.ctid from quest_rewards_private.settlements q where q.settled_at<clock_timestamp()-interval '7 days' limit 100);
 delete from quest_rewards_private.limits l where l.ctid in(select q.ctid from quest_rewards_private.limits q where q.until_at<clock_timestamp()-interval '1 day' limit 100);
end $h$;
-- Verify persisted finished public game, exact signed seat roster and graded accepted answers.
-- Deterministic user lock order avoids overlapping group settlements deadlocking. Exactly-once result ledger and edition/day uniqueness.
create function quest_rewards_private.settle(kind text, match uuid) returns void language plpgsql set search_path=pg_catalog,pg_temp as $h$
declare
 edition_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;
 r record; verdict text; earned integer; last_earned timestamptz; t timestamptz:=clock_timestamp(); day date:=(t at time zone 'Asia/Manila')::date;
begin
 if kind='duel' then
   select m.edition,m.phase,(select coalesce(jsonb_agg(jsonb_build_object('uid',v.uid,'seat',v.seat)),'[]') from (values(m.first_user,0),(m.second_user,1)) v(uid,seat) where v.uid is not null)
    into edition_id,phase,roster from quest_private.matches m where m.id=match;
 elsif kind='group' then
   select m.edition,m.phase,(select coalesce(jsonb_agg(jsonb_build_object('uid',s.member,'seat',p.n-1)),'[]')
     from jsonb_array_elements(m.players) with ordinality p(v,n) join quest_private.seats s on s.lobby=m.id and s.token::text=p.v->>'token' where s.member is not null)
    into edition_id,phase,roster from quest_private.lobbies m where m.id=match;
 else return;end if;
 if not found or phase is distinct from 'finished' then return;end if;
 select count(*) into graded_count from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 cross join lateral jsonb_array_elements(e.questions) q
 where e.code=edition_id and e.access='public' and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
 and (e.expires is null or e.expires>t) and q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true';
 insert into quest_rewards_private.settlements(match_kind,match_id,settled_at) values(kind,match,t)
 on conflict do nothing returning match_id into marker;
 if marker is null then return;end if;
 with unique_seats as(
  select p.uid,min(p.seat) seat from jsonb_to_recordset(roster) p(uid uuid,seat integer) join auth.users u on u.id=p.uid and u.deleted_at is null group by p.uid having count(*)=1
 ), totals as (
  select p.uid,count(a.round_no) answered,count(*) filter(where a.correct) correct
   from unique_seats p left join quest_rewards_private.rounds a on a.match_kind=kind and a.match_id=match and a.edition=edition_id and a.user_id=p.uid and a.seat=p.seat
    and exists(select 1 from auth.sessions x join auth.users u on u.id=x.user_id where x.id=a.session_id and x.user_id=p.uid and (x.not_after is null or x.not_after>t) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=t) and u.deleted_at is null)
   group by p.uid
 )
 select coalesce(jsonb_agg(jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3) order by uid),'[]') into candidates from totals;
 select count(*) into qualifying from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean) where c.qualified;
 for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean) order by uid loop
  if not r.qualified then verdict:='not_eligible';
  elsif qualifying<2 then verdict:='need_signed_players';
  else
   insert into quest_rewards_private.wallets(user_id) values(r.uid) on conflict do nothing;
   perform 1 from quest_rewards_private.wallets w where w.user_id=r.uid for update;
   select count(*) into earned from quest_rewards_private.results x where x.user_id=r.uid and x.earned_day=day and x.status='earned';
   select max(x.settled_at) into last_earned from quest_rewards_private.results x where x.user_id=r.uid and x.status='earned';
   if earned>=6 then verdict:='daily_cap';
   elsif exists(select 1 from quest_rewards_private.results x where x.user_id=r.uid and x.edition=edition_id and x.earned_day=day and x.status='earned') then verdict:='edition_cap';
   elsif last_earned>t-interval '5 minutes' then verdict:='cooldown';
   else verdict:='earned';end if;
  end if;
  insert into quest_rewards_private.results(match_kind,match_id,edition,user_id,status,xp,coins,settled_at,earned_day)
   values(kind,match,edition_id,r.uid,verdict,case when verdict='earned' then 20 else 0 end,case when verdict='earned' then 5 else 0 end,t,day);
  if verdict='earned' then
   update quest_rewards_private.wallets set xp=xp+20,coins=coins+5,updated_at=t where user_id=r.uid;
  end if;
 end loop;
 delete from quest_rewards_private.rounds a where a.match_kind=kind and a.match_id=match;
end $h$;
-- The game returns ONLY the owned signed seat's result; never another player's wallet or account identifiers.
create function quest_rewards_private.own_result(kind text,match uuid,uid uuid) returns jsonb language plpgsql set search_path=pg_catalog,pg_temp as $h$
declare r quest_rewards_private.results;
begin
 if uid is null then return '{"status":"guest","xp":0,"coins":0}';end if;
 if student_identity_private.current_user_id() is distinct from uid then return '{"status":"sign_in","xp":0,"coins":0}';end if;
 select * into r from quest_rewards_private.results q where q.match_kind=kind and q.match_id=match and q.user_id=uid;
 if not found then return '{"status":"not_eligible","xp":0,"coins":0}';end if;
 return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);
end $h$;
revoke all on all functions in schema quest_rewards_private from public,anon,authenticated;

create function public.quest_public_rewards(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $h$
declare u uuid:=student_identity_private.current_user_id(); w quest_rewards_private.wallets; t timestamptz:=clock_timestamp();day date:=(t at time zone 'Asia/Manila')::date;
 hero text; cost integer; hits integer; claimed integer; last_award timestamptz;
begin
 if u is null or op is null or op not in ('read','unlock','equip') or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>180 then return '{"error":"Sign in to open public rewards."}';end if;
 if (op='read' and args<>'{}'::jsonb) or (op<>'read' and (args-'heroId')<>'{}'::jsonb) then return '{"error":"Invalid public rewards request."}';end if;
 if op<>'read' then hero:=args->>'heroId';cost:=quest_rewards_private.hero_cost(hero);if cost is null then return '{"error":"Choose an available public hero."}';end if;end if;
 insert into quest_rewards_private.limits as l values(u,t+interval '1 minute',1)
 on conflict(user_id) do update set hits=case when l.until_at<=t then 1 else l.hits+1 end,until_at=case when l.until_at<=t then t+interval '1 minute' else l.until_at end returning l.hits into hits;
 if hits>120 then return '{"error":"Public rewards busy. Please try again in a minute."}';end if;
 if op='read' then
  select * into w from quest_rewards_private.wallets q where q.user_id=u;
 else
  insert into quest_rewards_private.wallets(user_id) values(u) on conflict do nothing;
  select * into w from quest_rewards_private.wallets q where q.user_id=u for update;
  if cost>0 and not hero=any(w.unlocked) then
   if op<>'unlock' or w.coins<cost then return '{"error":"Public hero locked or not enough public coins."}';end if;
   w.coins:=w.coins-cost;w.unlocked:=array_append(w.unlocked,hero);
  end if;
  w.equipped:=hero;
  update quest_rewards_private.wallets set coins=w.coins,unlocked=w.unlocked,equipped=w.equipped,updated_at=t where user_id=u;
 end if;
 select count(*) into claimed from quest_rewards_private.results r where r.user_id=u and r.earned_day=day and r.status='earned';
 select max(r.settled_at) into last_award from quest_rewards_private.results r where r.user_id=u and r.status='earned';
 return jsonb_build_object('xp',coalesce(w.xp,0),'coins',coalesce(w.coins,0),'unlocked',coalesce(w.unlocked,'{}'::text[]),'equipped',w.equipped,
    'dailyEarned',claimed,'dailyCap',6,'lastAward',last_award,'day',day);
end $h$;
revoke all on function public.quest_public_rewards(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_public_rewards(text,jsonb) to authenticated;

-- Exact guarded existing production match engine patches. New-seat hero entitlement only (never rewrite active players),
-- accepted graded round ledger and settled own public reward outcome at true finished state.
do $migration$
declare
 duel text:=pg_get_functiondef('public.quest_match(text,jsonb)'::regprocedure);
 grp text:=pg_get_functiondef('public.quest_group(text,jsonb)'::regprocedure);
 round_anchor text:=$r$     m.answers:=m.answers||jsonb_build_object(seat::text,pts);$r$;
 finish_anchor text:=$r$ if m.mode='tug' then output:=output||jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)); end if;
 return output;$r$;
 prune_anchor text:=$r$   delete from quest_private.match_limits where until_at<t-interval '1 minute';$r$;
 duel_join text:=$r$ else
   player:=jsonb_build_object('name',nick,'hero',hero,'score',0,'ready',false);$r$;
 group_join text:=$r$ if previous.id is null then
   if m.expires is null then$r$;
 group_return text:=$r$ if seat is null or op='leave' or m.phase='cancelled' then return jsonb_build_object('phase','cancelled');end if;$r$;
begin
 if array_length(string_to_array(duel,round_anchor),1) is distinct from 2 or array_length(string_to_array(grp,round_anchor),1) is distinct from 2
 or array_length(string_to_array(duel,finish_anchor),1) is distinct from 2 or array_length(string_to_array(grp,finish_anchor),1) is distinct from 2
 or array_length(string_to_array(duel,prune_anchor),1) is distinct from 2 or array_length(string_to_array(grp,prune_anchor),1) is distinct from 2
 or array_length(string_to_array(duel,duel_join),1) is distinct from 2 or array_length(string_to_array(grp,group_join),1) is distinct from 2
 or array_length(string_to_array(grp,group_return),1) is distinct from 2
 then raise exception 'Unexpected public match engine; public rewards migration stopped';end if;
 duel:=replace(duel,round_anchor,round_anchor||$r$
     if q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true' then
       perform quest_rewards_private.record_round('duel',m.id,m.edition,seat,m.round_no,uid,hit=1);
     end if;$r$);
 grp:=replace(grp,round_anchor,round_anchor||$r$
     if q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true' then
       perform quest_rewards_private.record_round('group',m.id,m.edition,seat,m.round_no,uid,hit=1);
     end if;$r$);
 duel:=replace(duel,finish_anchor,$r$ if m.phase='finished' then
   perform quest_rewards_private.settle('duel',m.id);
   output:=output||jsonb_build_object('publicReward',quest_rewards_private.own_result('duel',m.id,uid));
 end if;
 if m.mode='tug' then output:=output||jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)); end if;
 return output;$r$);
 grp:=replace(grp,group_return,$r$ if m.phase='finished' then perform quest_rewards_private.settle('group',m.id);end if;
 if seat is null or op='leave' or m.phase='cancelled' then return jsonb_build_object('phase','cancelled');end if;$r$);
 grp:=replace(grp,finish_anchor,$r$ if m.phase='finished' then
   output:=output||jsonb_build_object('publicReward',quest_rewards_private.own_result('group',m.id,uid));
 end if;
 if m.mode='tug' then output:=output||jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)); end if;
 return output;$r$);
 duel:=replace(duel,prune_anchor,prune_anchor||$r$
   perform quest_rewards_private.prune();$r$);
 grp:=replace(grp,prune_anchor,prune_anchor||$r$
   perform quest_rewards_private.prune();$r$);
 duel:=replace(duel,duel_join,$r$ else
   if not quest_rewards_private.hero_allowed(uid,hero) then return jsonb_build_object('error','Choose a free or owned public hero.');end if;
   player:=jsonb_build_object('name',nick,'hero',hero,'score',0,'ready',false);$r$);
 grp:=replace(grp,group_join,$r$ if previous.id is null then
   if not quest_rewards_private.hero_allowed(uid,hero) then return jsonb_build_object('error','Choose a free or owned public hero.');end if;
   if m.expires is null then$r$);
 execute duel;execute grp;
end $migration$;
commit;
