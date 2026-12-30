-- REVIEW ONLY. Restore previous function definitions exactly; keep earned history and wallets intact.
-- Retain derived private ledger as evidence. Any later resumption requires reviewed remapping.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table quest_rewards_private.wallets in share row exclusive mode;
lock table quest_rewards_private.results in share row exclusive mode;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.own_result(text,uuid,uuid)'::regprocedure);
begin
 if md5(d) is distinct from '1ef3074e0d0f95f90ac060d4e6959e21' then raise exception 'Function predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$ select a.earned_count,a.last_earned_at into n,last_at from quest_private.editions e
 join quest_rewards_private.quiz_awards a on a.source_owner=e.owner and a.source_quiz=e.quiz_id and a.user_id=uid
 where e.code=r.edition and e.access='public';
 if not found then
  if not exists(select 1 from quest_private.editions e where e.code=r.edition and e.access='public') then
   return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);
  end if;
  n:=0;
 end if;
 return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins,'quizRewardsEarned',least(n,5),'quizRewardsRemaining',greatest(5-n,0),'quizNextRewardAt',case when n<5 and last_at is not null then last_at+interval '168 hours' else null end);$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$ select a.earned_count,a.last_earned_at into n,last_at from quest_private.editions e
 join quest_rewards_private.quiz_awards a on a.source_owner=e.owner and a.source_quiz=e.quiz_id and a.user_id=uid
 where e.code=r.edition and e.access='public';
 if not found then
  if not exists(select 1 from quest_private.editions e where e.code=r.edition and e.access='public') then
   return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);
  end if;
  n:=0;
 end if;
 return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins,'quizRewardsEarned',least(n,5),'quizRewardsRemaining',greatest(5-n,0),'quizNextRewardAt',case when n<5 and last_at is not null then last_at+interval '168 hours' else null end);$old$,$new$ return jsonb_build_object('status',r.status,'xp',r.xp,'coins',r.coins);$new$);
 if array_length(string_to_array(d,$old$declare r quest_rewards_private.results; n bigint; last_at timestamptz;$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$declare r quest_rewards_private.results; n bigint; last_at timestamptz;$old$,$new$declare r quest_rewards_private.results;$new$);
 if md5(d) is distinct from '325afa68c114c8a503858941e46eb961' then raise exception 'Revised definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.own_result(text,uuid,uuid)'::regprocedure)) is distinct from '325afa68c114c8a503858941e46eb961' then raise exception 'Published definition mismatch';end if;
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure);
begin
 if md5(d) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Function predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$   if exists(select 1 from quest_rewards_private.quiz_awards x where x.user_id=r.uid and x.source_owner=quiz_source_owner and x.source_quiz=quiz_source_id and (x.earned_count>=5 or x.last_earned_at>t-interval '168 hours')) then verdict:='edition_cap';
   elsif earned>=6 then verdict:='daily_cap';$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$   if exists(select 1 from quest_rewards_private.quiz_awards x where x.user_id=r.uid and x.source_owner=quiz_source_owner and x.source_quiz=quiz_source_id and (x.earned_count>=5 or x.last_earned_at>t-interval '168 hours')) then verdict:='edition_cap';
   elsif earned>=6 then verdict:='daily_cap';$old$,$new$   if earned>=6 then verdict:='daily_cap';
   elsif exists(select 1 from quest_rewards_private.results x where x.user_id=r.uid and x.edition=edition_id and x.earned_day=day and x.status='earned') then verdict:='edition_cap';$new$);
 if array_length(string_to_array(d,$old$ if not found or phase is distinct from 'finished' then return;end if;
 select e.owner,e.quiz_id into quiz_source_owner,quiz_source_id from quest_private.editions e where e.code=edition_id;
 select count(*) into graded_count$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$ if not found or phase is distinct from 'finished' then return;end if;
 select e.owner,e.quiz_id into quiz_source_owner,quiz_source_id from quest_private.editions e where e.code=edition_id;
 select count(*) into graded_count$old$,$new$ if not found or phase is distinct from 'finished' then return;end if;
 select count(*) into graded_count$new$);
 if array_length(string_to_array(d,$old$ edition_id uuid; quiz_source_owner uuid; quiz_source_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;$old$),1) is distinct from 2 then raise exception 'Policy anchor mismatch';end if;
 d:=replace(d,$old$ edition_id uuid; quiz_source_owner uuid; quiz_source_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;$old$,$new$ edition_id uuid; roster jsonb; phase text; graded_count integer; candidates jsonb; qualifying integer; marker uuid;$new$);
 if md5(d) is distinct from 'd612305420f93e7caf7c078d0c5e5c14' then raise exception 'Revised definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)) is distinct from 'd612305420f93e7caf7c078d0c5e5c14' then raise exception 'Published definition mismatch';end if;
end $patch$;
drop trigger public_reward_lifetime_claim on quest_rewards_private.results;
drop function quest_rewards_private.claim_quiz_award();
drop function public.quest_public_reward_eligibility(jsonb);
commit;
