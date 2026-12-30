-- REVIEW ONLY. Five lifetime rewarded public matches per stable creator quiz, at least 168 hours apart.
-- Preserve wallet balances, prior earned results, class rewards, qualifications and existing caps.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table quest_rewards_private.wallets in share row exclusive mode;
lock table quest_rewards_private.results in share row exclusive mode;
do $guard$
begin
 if md5(pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)) is distinct from 'd612305420f93e7caf7c078d0c5e5c14' or
 md5(pg_get_functiondef('quest_rewards_private.own_result(text,uuid,uuid)'::regprocedure)) is distinct from '325afa68c114c8a503858941e46eb961' then
  raise exception 'Unexpected public reward predecessor; migration stopped';
 end if;
 if to_regclass('quest_rewards_private.quiz_awards') is not null or
    to_regprocedure('quest_rewards_private.claim_quiz_award()') is not null or
    exists(select 1 from pg_trigger where tgrelid='quest_rewards_private.results'::regclass and not tgisinternal) then
  raise exception 'Unexpected existing claim schema; migration stopped';
 end if;
 if exists(select 1 from quest_rewards_private.results r left join quest_private.editions e on e.code=r.edition where r.status='earned' and e.code is null) then
  raise exception 'Unmapped earned history; cannot invent quiz source identities';
 end if;
end $guard$;
-- Do not limit historic earned_count to five: grandfather all genuine rewards
-- without rewriting/debiting any wallet, including manually credited balances.
create table quest_rewards_private.quiz_awards(
 user_id uuid not null references auth.users(id) on delete cascade,
 source_owner uuid not null,
 source_quiz uuid not null,
 earned_count bigint not null check(earned_count>0),
 last_earned_at timestamptz not null,
 primary key(user_id,source_owner,source_quiz)
);
alter table quest_rewards_private.quiz_awards enable row level security;
revoke all on table quest_rewards_private.quiz_awards from public,anon,authenticated;
insert into quest_rewards_private.quiz_awards(user_id,source_owner,source_quiz,earned_count,last_earned_at)
 select r.user_id,e.owner,e.quiz_id,count(*),max(r.settled_at)
 from quest_rewards_private.results r join quest_private.editions e on e.code=r.edition
 where r.status='earned' group by r.user_id,e.owner,e.quiz_id;
-- A final atomic guard also protects against concurrent transactions with an older
-- function snapshot. The per-user wallet row lock in settle() serializes ordinary
-- duel/group claims; this conditional upsert independently enforces both limits.
create function quest_rewards_private.claim_quiz_award() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $claim$
declare creator uuid; source_id uuid;
begin
 select e.owner,e.quiz_id into creator,source_id from quest_private.editions e where e.code=new.edition;
 if not found then raise exception 'Missing public reward source identity'; end if;
 insert into quest_rewards_private.quiz_awards as a(user_id,source_owner,source_quiz,earned_count,last_earned_at)
 values(new.user_id,creator,source_id,1,new.settled_at)
 on conflict(user_id,source_owner,source_quiz) do update
 set earned_count=a.earned_count+1,last_earned_at=excluded.last_earned_at
 where a.earned_count<5 and a.last_earned_at<=excluded.last_earned_at-interval '168 hours';
 if not found then raise exception 'Public reward quiz limit reached' using errcode='23505';end if;
 return new;
end $claim$;
revoke all on function quest_rewards_private.claim_quiz_award() from public,anon,authenticated;
create trigger public_reward_lifetime_claim before insert on quest_rewards_private.results
 for each row when(new.status='earned') execute function quest_rewards_private.claim_quiz_award();
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure);
begin
 if md5(d) is distinct from 'd612305420f93e7caf7c078d0c5e5c14' then raise exception 'Function predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$ edition_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$ edition_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;$old$,$new$ edition_id uuid; quiz_source_owner uuid; quiz_source_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;$new$);
 if array_length(string_to_array(d,$old$ if not found or phase is distinct from 'finished' then return;end if;
 select count(*) into graded_count$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$ if not found or phase is distinct from 'finished' then return;end if;
 select count(*) into graded_count$old$,$new$ if not found or phase is distinct from 'finished' then return;end if;
 select e.owner,e.quiz_id into quiz_source_owner,quiz_source_id from quest_private.editions e where e.code=edition_id;
 select count(*) into graded_count$new$);
 if array_length(string_to_array(d,$old$   if earned>=6 then verdict:='daily_cap';
   elsif exists(select 1 from quest_rewards_private.results x where x.user_id=r.uid and x.edition=edition_id and x.earned_day=day and x.status='earned') then verdict:='edition_cap';$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$   if earned>=6 then verdict:='daily_cap';
   elsif exists(select 1 from quest_rewards_private.results x where x.user_id=r.uid and x.edition=edition_id and x.earned_day=day and x.status='earned') then verdict:='edition_cap';$old$,$new$   if exists(select 1 from quest_rewards_private.quiz_awards x where x.user_id=r.uid and x.source_owner=quiz_source_owner and x.source_quiz=quiz_source_id and (x.earned_count>=5 or x.last_earned_at>t-interval '168 hours')) then verdict:='edition_cap';
   elsif earned>=6 then verdict:='daily_cap';$new$);
 if md5(d) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Revised definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Published definition mismatch';end if;
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.own_result(text,uuid,uuid)'::regprocedure);
begin
 if md5(d) is distinct from '325afa68c114c8a503858941e46eb961' then raise exception 'Function predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$declare r quest_rewards_private.results;$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$declare r quest_rewards_private.results;$old$,$new$declare r quest_rewards_private.results; n bigint; last_at timestamptz;$new$);
 if array_length(string_to_array(d,$old$ return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$ return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);$old$,$new$ select a.earned_count,a.last_earned_at into n,last_at from quest_private.editions e
 join quest_rewards_private.quiz_awards a on a.source_owner=e.owner and a.source_quiz=e.quiz_id and a.user_id=uid
 where e.code=r.edition and e.access='public';
 if not found then
  if not exists(select 1 from quest_private.editions e where e.code=r.edition and e.access='public') then
   return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);
  end if;
  n:=0;
 end if;
 return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins,'quizRewardsEarned',least(n,5),'quizRewardsRemaining',greatest(5-n,0),'quizNextRewardAt',case when n<5 and last_at is not null then last_at+interval '168 hours' else null end);$new$);
 if md5(d) is distinct from '1ef3074e0d0f95f90ac060d4e6959e21' then raise exception 'Revised definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.own_result(text,uuid,uuid)'::regprocedure)) is distinct from '1ef3074e0d0f95f90ac060d4e6959e21' then raise exception 'Published definition mismatch';end if;
end $patch$;
-- Signed-in account only, batch at most 50 public quiz edition codes.
-- No caller-supplied identity, answers, other players, class data or source IDs.
create function public.quest_public_reward_eligibility(codes jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $eligibility$
declare u uuid:=student_identity_private.current_user_id();t timestamptz:=clock_timestamp();
 day date:=(t at time zone 'Asia/Manila')::date;daily integer;last_at timestamptz;hits integer;result jsonb;
begin
 if u is null or jsonb_typeof(codes) is distinct from 'array' or pg_column_size(codes)>3000 then
  return '{"error":"Sign in for public reward eligibility."}';
 end if;
 if jsonb_array_length(codes) not between 1 and 50 then return '{"error":"Invalid quiz list."}';end if;
 if exists(select 1 from jsonb_array_elements(codes) v where jsonb_typeof(v) is distinct from 'string'
   or v#>>'{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
  return '{"error":"Invalid quiz code."}';end if;
 insert into quest_rewards_private.limits as l values(u,t+interval '1 minute',1)
 on conflict(user_id) do update set hits=case when l.until_at<=t then 1 else l.hits+1 end,until_at=case when l.until_at<=t then t+interval '1 minute' else l.until_at end returning l.hits into hits;
 if hits>120 then return '{"error":"Reward eligibility busy. Try again shortly."}';end if;
 select count(*) filter(where r.earned_day=day),max(r.settled_at) into daily,last_at from quest_rewards_private.results r where r.user_id=u and r.status='earned';
 select coalesce(jsonb_object_agg(z.code,jsonb_build_object(
    'earned',least(coalesce(z.earned_count,0),5),'remaining',greatest(5-coalesce(z.earned_count,0),0),
    'nextRewardAt',case when coalesce(z.earned_count,0)>=5 or z.quiz_last is null then null else z.quiz_last+interval '168 hours' end,
    'status',case when coalesce(z.earned_count,0)>=5 then 'complete'
      when z.quiz_last>t-interval '168 hours' then 'quiz_cooldown'
      when daily>=6 then 'daily_cap' when last_at>t-interval '5 minutes' then 'match_cooldown' else 'available' end
  )), '{}'::jsonb) into result
 from (select e.code,a.earned_count,a.last_earned_at quiz_last
   from (select distinct v::uuid as code from jsonb_array_elements_text(codes) v) requested
   join quest_private.editions e on e.code=requested.code
   join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
   left join quest_rewards_private.quiz_awards a on a.user_id=u and a.source_owner=e.owner and a.source_quiz=e.quiz_id
   where e.access='public' and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
    and (e.expires is null or e.expires>t)) z;
 return result;
end $eligibility$;
revoke all on function public.quest_public_reward_eligibility(jsonb) from public,anon,authenticated;
grant execute on function public.quest_public_reward_eligibility(jsonb) to authenticated;
commit;
