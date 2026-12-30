-- REVIEW ONLY. Public scripture achievement variants; apply only after the separately approved reward cadence migration.
-- No prior scores fabricated; accepted round records from prior games have already been pruned.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table quest_rewards_private.wallets in share row exclusive mode;
lock table quest_rewards_private.results in share row exclusive mode;
do $guard$
begin
 if md5(pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Unexpected mastery predecessor';end if;
 if md5(pg_get_functiondef('quest_rewards_private.hero_allowed(uuid,text)'::regprocedure)) is distinct from '60b0cb67ca2609735883af08c974950c' then raise exception 'Unexpected mastery predecessor';end if;
 if md5(pg_get_functiondef('hero_collection_private.play(text,jsonb)'::regprocedure)) is distinct from '4d3228d08b7d874fb325d58109d32a15' then raise exception 'Unexpected mastery predecessor';end if;
 if to_regclass('quest_rewards_private.scripture_mastery_sources') is not null or to_regclass('quest_rewards_private.scripture_mastery') is not null or to_regclass('quest_rewards_private.scripture_unlocks') is not null or to_regclass('quest_rewards_private.scripture_public_main') is not null or to_regprocedure('public.quest_scripture_mastery(text,jsonb)') is not null then raise exception 'Existing mastery schema; review required';end if;
end $guard$;
create table quest_rewards_private.scripture_mastery_sources(
 source_owner uuid not null,source_quiz uuid not null,primary key(source_owner,source_quiz)
);
-- Resolve the exact known public edition IDs to canonical source pairs inside the private database.
-- Do not hardcode or expose creator or source document UUIDs in repository code.
-- Future eligible scripture sources require a separately reviewed whitelist addition.
insert into quest_rewards_private.scripture_mastery_sources
 select e.owner,e.quiz_id from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code='e052aeab-9ba8-4e57-9b58-37f68ca31a64' and e.access='public' and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false) and (e.expires is null or e.expires>clock_timestamp());
insert into quest_rewards_private.scripture_mastery_sources
 select e.owner,e.quiz_id from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code='6dea511c-8763-430e-bdce-137997ee49e5' and e.access='public' and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false) and (e.expires is null or e.expires>clock_timestamp());
insert into quest_rewards_private.scripture_mastery_sources
 select e.owner,e.quiz_id from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code='5cd3d6e7-ab29-4afb-a2e1-cf50ba1a0073' and e.access='public' and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false) and (e.expires is null or e.expires>clock_timestamp());
insert into quest_rewards_private.scripture_mastery_sources
 select e.owner,e.quiz_id from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code='62c0387a-8be9-406b-9de5-947758afbe37' and e.access='public' and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false) and (e.expires is null or e.expires>clock_timestamp());
insert into quest_rewards_private.scripture_mastery_sources
 select e.owner,e.quiz_id from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code='0db09fa3-77d6-4ccf-979e-1e9098b4f398' and e.access='public' and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false) and (e.expires is null or e.expires>clock_timestamp());
do $source_guard$ begin
 if (select count(*) from quest_rewards_private.scripture_mastery_sources)<>5 then raise exception 'Curated scripture source identity changed; review required';end if;
end $source_guard$;
create table quest_rewards_private.scripture_mastery(
 user_id uuid not null references auth.users(id) on delete cascade,
 source_owner uuid not null,source_quiz uuid not null,
 graded integer not null check(graded between 5 and 100),correct integer not null check(correct>=0 and correct<=graded),
 best_at timestamptz not null,
 primary key(user_id,source_owner,source_quiz),
 foreign key(source_owner,source_quiz) references quest_rewards_private.scripture_mastery_sources
);
create table quest_rewards_private.scripture_unlocks(
 user_id uuid not null references auth.users(id) on delete cascade,
 sku text not null check(sku in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness')),
 paid integer not null check((sku='mastery-esther-courage' and paid=10) or (sku='mastery-moses-covenant' and paid=20) or (sku='mastery-paul-witness' and paid=30)),
 unlocked_at timestamptz not null default clock_timestamp(),primary key(user_id,sku)
);
create table quest_rewards_private.scripture_public_main(
 user_id uuid primary key,sku text not null,
 foreign key(user_id,sku) references quest_rewards_private.scripture_unlocks(user_id,sku) on delete cascade
);
alter table quest_rewards_private.scripture_mastery_sources enable row level security;
alter table quest_rewards_private.scripture_mastery enable row level security;
alter table quest_rewards_private.scripture_unlocks enable row level security;
alter table quest_rewards_private.scripture_public_main enable row level security;
revoke all on quest_rewards_private.scripture_mastery_sources,quest_rewards_private.scripture_mastery,quest_rewards_private.scripture_unlocks,quest_rewards_private.scripture_public_main from public,anon,authenticated;
-- Called only by guarded server settlement after verifying qualifying accepted rounds and two distinct signed participants.
-- Replays may improve learning without earning additional currency. One row per creator quiz, no answer text.
create function quest_rewards_private.record_scripture_mastery(u uuid,o uuid,q uuid,graded integer,correct integer,t timestamptz) returns void
language plpgsql set search_path=pg_catalog,pg_temp as $mastery$
begin
 if u is null or graded not between 5 and 100 or correct not between 0 and graded or t is null then return;end if;
 if not exists(select 1 from quest_rewards_private.scripture_mastery_sources s where s.source_owner=o and s.source_quiz=q) then return;end if;
 insert into quest_rewards_private.scripture_mastery as m(user_id,source_owner,source_quiz,graded,correct,best_at)
 values(u,o,q,graded,correct,t)
 on conflict(user_id,source_owner,source_quiz) do update set graded=excluded.graded,correct=excluded.correct,best_at=excluded.best_at
 where excluded.correct*m.graded>m.correct*excluded.graded;
end $mastery$;
revoke all on function quest_rewards_private.record_scripture_mastery(uuid,uuid,uuid,integer,integer,timestamptz) from public,anon,authenticated;
create function public.quest_scripture_mastery(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $mastery_rpc$
declare u uuid:=student_identity_private.current_user_id();wanted_sku text;cost integer;threshold integer;target integer;have integer;balance integer;t timestamptz:=clock_timestamp();hits integer;result jsonb;current_sku text;
begin
 if u is null or op is null or op not in ('read','unlock') or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>250 then return '{"error":"Verified sign-in required."}';end if;
 if (op='read' and args<>'{}') or (op='unlock' and ((args-'sku'-'expectedAccount')<>'{}' or args->>'expectedAccount' is distinct from u::text or jsonb_typeof(args->'sku') is distinct from 'string')) then return '{"error":"Invalid mastery request."}';end if;
 if op='unlock' then wanted_sku:=args->>'sku';
  select v.cost,v.threshold,v.target into cost,threshold,target from (values('mastery-esther-courage',10,80,2),('mastery-moses-covenant',20,85,3),('mastery-paul-witness',30,90,5)) v(id,cost,threshold,target) where v.id=wanted_sku;
  if not found then return '{"error":"Choose a scripture achievement variant."}';end if;
 end if;
 insert into quest_rewards_private.limits as l values(u,t+interval '1 minute',1)
 on conflict(user_id) do update set hits=case when l.until_at<=t then 1 else l.hits+1 end,until_at=case when l.until_at<=t then t+interval '1 minute' else l.until_at end returning l.hits into hits;
 if hits>120 then return '{"error":"Mastery busy. Try again shortly."}';end if;
 if op='unlock' then
  insert into quest_rewards_private.wallets(user_id) values(u) on conflict do nothing;
  select w.coins into balance from quest_rewards_private.wallets w where w.user_id=u for update;
  if not exists(select 1 from quest_rewards_private.scripture_unlocks r where r.user_id=u and r.sku=wanted_sku) then
   select count(*) into have from quest_rewards_private.scripture_mastery m where m.user_id=u and m.correct*100>=m.graded*threshold;
   if have<target or balance<cost then return '{"error":"Earn the required mastery and public coins first."}';end if;
   insert into quest_rewards_private.scripture_unlocks values(u,wanted_sku,cost,t);
   update quest_rewards_private.wallets w set coins=w.coins-cost,updated_at=t where w.user_id=u;
  end if;
 end if;
 select w.coins into balance from quest_rewards_private.wallets w where w.user_id=u;
 select d.sku into current_sku from quest_rewards_private.scripture_public_main d where d.user_id=u;
 select jsonb_agg(jsonb_build_object('sku',v.id,'cost',v.cost,'threshold',v.threshold,'target',v.target,
  'mastered',(select count(*) from quest_rewards_private.scripture_mastery m where m.user_id=u and m.correct*100>=m.graded*v.threshold),
  'owned',exists(select 1 from quest_rewards_private.scripture_unlocks r where r.user_id=u and r.sku=v.id))) into result
  from (values('mastery-esther-courage',10,80,2),('mastery-moses-covenant',20,85,3),('mastery-paul-witness',30,90,5)) v(id,cost,threshold,target);
 return jsonb_build_object('coins',coalesce(balance,0),'variants',result,'mainHero',current_sku);
end $mastery_rpc$;
revoke all on function public.quest_scripture_mastery(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_scripture_mastery(text,jsonb) to authenticated;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure);
begin
 if md5(d) is distinct from '479d2fff81c3900b0cbf1900b5d44e32' then raise exception 'Mastery predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3)$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3)$old$,$new$jsonb_build_object('uid',uid,'qualified',graded_count>=5 and answered>=((graded_count*3+3)/4) and correct>=3,'correct',correct)$new$);
 if array_length(string_to_array(d,$old$for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean) order by uid loop$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean) order by uid loop$old$,$new$for r in select * from jsonb_to_recordset(candidates) c(uid uuid,qualified boolean,correct integer) order by uid loop$new$);
 if array_length(string_to_array(d,$old$   if exists(select 1 from quest_rewards_private.quiz_awards$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$   if exists(select 1 from quest_rewards_private.quiz_awards$old$,$new$   perform quest_rewards_private.record_scripture_mastery(r.uid,quiz_source_owner,quiz_source_id,graded_count,r.correct,t);
   if exists(select 1 from quest_rewards_private.quiz_awards$new$);
 if md5(d) is distinct from '3c15f1ad57c7862d35a38e3be15d1bd3' then raise exception 'Mastery definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)) is distinct from '3c15f1ad57c7862d35a38e3be15d1bd3' then raise exception 'Mastery installed definition mismatch';end if;
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('quest_rewards_private.hero_allowed(uuid,text)'::regprocedure);
begin
 if md5(d) is distinct from '60b0cb67ca2609735883af08c974950c' then raise exception 'Mastery predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$ if cost is null then return false;end if;$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$ if cost is null then return false;end if;$old$,$new$ if hero in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness') then
  return uid is not null and actual is not distinct from uid and exists(select 1 from quest_rewards_private.scripture_unlocks x where x.user_id=uid and x.sku=hero);
 end if;
 if cost is null then return false;end if;$new$);
 if md5(d) is distinct from '03c58504e81348fc40e4ec0092289429' then raise exception 'Mastery definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('quest_rewards_private.hero_allowed(uuid,text)'::regprocedure)) is distinct from '03c58504e81348fc40e4ec0092289429' then raise exception 'Mastery installed definition mismatch';end if;
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('hero_collection_private.play(text,jsonb)'::regprocedure);
begin
 if md5(d) is distinct from '4d3228d08b7d874fb325d58109d32a15' then raise exception 'Mastery predecessor mismatch';end if;
 if array_length(string_to_array(d,$old$from unnest(registry) i where quest_rewards_private.hero_allowed(u,i);$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$from unnest(registry) i where quest_rewards_private.hero_allowed(u,i);$old$,$new$from unnest(registry||array['mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness']) i where quest_rewards_private.hero_allowed(u,i);$new$);
 if array_length(string_to_array(d,$old$  -- Existing public wallet ownership is sound even if the person has never opened Vault.$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$  -- Existing public wallet ownership is sound even if the person has never opened Vault.$old$,$new$  if kind='public' and h in ('mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness') then
   insert into quest_rewards_private.scripture_public_main as d(user_id,sku) values(u,h) on conflict(user_id) do update set sku=excluded.sku;
  else
   if kind='public' then delete from quest_rewards_private.scripture_public_main d where d.user_id=u;end if;
  -- Existing public wallet ownership is sound even if the person has never opened Vault.$new$);
 if array_length(string_to_array(d,$old$   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
 elsif op='set_class' then$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
 elsif op='set_class' then$old$,$new$   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
  end if;
 elsif op='set_class' then$new$);
 if array_length(string_to_array(d,$old$ if kind='public' then
  return jsonb_build_object('eligible',eligible,$old$),1) is distinct from 2 then raise exception 'Mastery anchor mismatch';end if;
 d:=replace(d,$old$ if kind='public' then
  return jsonb_build_object('eligible',eligible,$old$,$new$ if kind='public' then
  select coalesce((select d.sku from quest_rewards_private.scripture_public_main d where d.user_id=u and eligible?d.sku),main_hero) into main_hero;
  return jsonb_build_object('eligible',eligible,$new$);
 if md5(d) is distinct from '58a82a9127143b94b3da3949ee9d3198' then raise exception 'Mastery definition mismatch';end if;
 execute d;
 if md5(pg_get_functiondef('hero_collection_private.play(text,jsonb)'::regprocedure)) is distinct from '58a82a9127143b94b3da3949ee9d3198' then raise exception 'Mastery installed definition mismatch';end if;
end $patch$;
commit;
