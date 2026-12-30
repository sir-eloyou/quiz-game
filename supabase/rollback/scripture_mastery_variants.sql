-- REVIEW ONLY rollback. Do not delete paid variant ownership or refund/debit balances.
-- Retain mastery and receipts for reviewed restoration; disable gameplay admission/RPC only.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table quest_rewards_private.wallets in share row exclusive mode;
lock table quest_rewards_private.results in share row exclusive mode;
do $patch$
declare d text:=pg_get_functiondef('hero_collection_private.play(text,jsonb)'::regprocedure);
begin
 if md5(d) is distinct from '58a82a9127143b94b3da3949ee9d3198' then raise exception 'Mastery predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$ if kind='public' then
  select coalesce((select d.sku from quest_rewards_private.scripture_public_main d where d.user_id=u and eligible?d.sku),main_hero) into main_hero;
  return jsonb_build_object('eligible',eligible,$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$ if kind='public' then
  select coalesce((select d.sku from quest_rewards_private.scripture_public_main d where d.user_id=u and eligible?d.sku),main_hero) into main_hero;
  return jsonb_build_object('eligible',eligible,$old$,$new$ if kind='public' then
  return jsonb_build_object('eligible',eligible,$new$);
 if array_length(string_to_array(d,$old$   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
  end if;
 elsif op='set_class' then$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
  end if;
 elsif op='set_class' then$old$,$new$   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
 elsif op='set_class' then$new$);
 if array_length(string_to_array(d,$old$  if kind='public' and h in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness') then
   insert into quest_rewards_private.scripture_public_main as d(user_id,sku) values(u,h) on conflict(user_id) do update set sku=excluded.sku;
  else
   if kind='public' then delete from quest_rewards_private.scripture_public_main d where d.user_id=u;end if;
  -- Existing public wallet ownership is sound even if the person has never opened Vault.$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$  if kind='public' and h in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness') then
   insert into quest_rewards_private.scripture_public_main as d(user_id,sku) values(u,h) on conflict(user_id) do update set sku=excluded.sku;
  else
   if kind='public' then delete from quest_rewards_private.scripture_public_main d where d.user_id=u;end if;
  -- Existing public wallet ownership is sound even if the person has never opened Vault.$old$,$new$  -- Existing public wallet ownership is sound even if the person has never opened Vault.$new$);
 if array_length(string_to_array(d,$old$from unnest(registry||array['mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness']) i where quest_rewards_private.hero_allowed(u,i);$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$from unnest(registry||array['mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness']) i where quest_rewards_private.hero_allowed(u,i);$old$,$new$from unnest(registry) i where quest_rewards_private.hero_allowed(u,i);$new$);
 if md5(d) is distinct from '4d3228d08b7d874fb325d58109d32a15' then raise exception 'Mastery definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('hero_collection_private.play(text,jsonb)'::regprocedure)) is distinct from '4d3228d08b7d874fb325d58109d32a15' then raise exception 'Mastery installed definition mismatch';end if;
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.hero_allowed(uuid,text)'::regprocedure);
begin
 if md5(d) is distinct from '03c58504e81348fc40e4ec0092289429' then raise exception 'Mastery predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$ if hero in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness') then
  return uid is not null and actual is not distinct from uid and exists(select 1 from quest_rewards_private.scripture_unlocks x where x.user_id=uid and x.sku=hero);
 end if;
 if cost is null then return false;end if;$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$ if hero in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness') then
  return uid is not null and actual is not distinct from uid and exists(select 1 from quest_rewards_private.scripture_unlocks x where x.user_id=uid and x.sku=hero);
 end if;
 if cost is null then return false;end if;$old$,$new$ if cost is null then return false;end if;$new$);
 if md5(d) is distinct from '60b0cb67ca2609735883af08c974950c' then raise exception 'Mastery definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.hero_allowed(uuid,text)'::regprocedure)) is distinct from '60b0cb67ca2609735883af08c974950c' then raise exception 'Mastery installed definition mismatch';end if;
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure);
begin
 if md5(d) is distinct from '3c15f1ad57c7862d35a38e3be15d1bd3' then raise exception 'Mastery predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$   perform quest_rewards_private.record_scripture_mastery(r.uid,quiz_source_owner,quiz_source_id,graded_count,r.correct,t);
   if exists(select 1 from quest_rewards_private.quiz_awards$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$   perform quest_rewards_private.record_scripture_mastery(r.uid,quiz_source_owner,quiz_source_id,graded_count,r.correct,t);
   if exists(select 1 from quest_rewards_private.quiz_awards$old$,$new$   if exists(select 1 from quest_rewards_private.quiz_awards$new$);
 if array_length(string_to_array(d,$old$for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean,correct integer) order by uid loop$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean,correct integer) order by uid loop$old$,$new$for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean) order by uid loop$new$);
 if array_length(string_to_array(d,$old$jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3,'correct',correct)$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3,'correct',correct)$old$,$new$jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3)$new$);
 if md5(d) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Mastery definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Mastery installed definition mismatch';end if;
end $patch$;
drop function public.quest_scripture_mastery(text,jsonb);
drop function quest_rewards_private.record_scripture_mastery(uuid,uuid,uuid,integer,integer,timestamptz);
commit;
