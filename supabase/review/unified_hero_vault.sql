-- REVIEW ONLY. Preserve existing wallet, score, account, receipt and public-match functions.
-- New private class override and read-only journey. Guarded linked admission + room board projection.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table if not exists hero_collection_private.play_settings(
 singleton boolean primary key default true check(singleton), enabled boolean not null default true
);
insert into hero_collection_private.play_settings(singleton,enabled) values(true,true) on conflict do nothing;
create table if not exists hero_collection_private.class_defaults(
 user_id uuid not null references auth.users(id) on delete cascade,
 link_id uuid not null references student_identity_private.links(id) on delete cascade,
 verified_at timestamptz not null,hero text not null check(length(hero) between 1 and 80),
 updated_at timestamptz not null default clock_timestamp(),primary key(user_id,link_id)
);
alter table hero_collection_private.play_settings enable row level security;
alter table hero_collection_private.class_defaults enable row level security;
revoke all on hero_collection_private.play_settings,hero_collection_private.class_defaults from public,anon,authenticated;
create or replace function hero_collection_private.hero_owned(u uuid,h text) returns boolean
language sql stable set search_path=pg_catalog,pg_temp as $$
 select coalesce(quest_rewards_private.hero_cost(h)=0 or (quest_rewards_private.hero_cost(h)=30 and exists(
 select from hero_collection_private.receipts r where r.user_id=u and r.kind='hero' and r.sku=h)),false)
$$;
create or replace function hero_collection_private.personal_gear(u uuid) returns jsonb
language sql stable set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_object_agg(e.key,e.value),'{}') from hero_collection_private.personal_defaults d
 cross join lateral jsonb_each_text(d.gear) e
 where d.user_id=u and exists(select from hero_collection_private.cosmetic_price(e.value) c where c.slot=e.key)
 and exists(select from hero_collection_private.receipts r where r.user_id=u and r.kind='cosmetic' and r.sku=e.value)
$$;
create or replace function hero_collection_private.safe_class_look(u uuid,h text,color text) returns jsonb
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare g jsonb;style text;
begin
 if not hero_collection_private.hero_owned(u,h) then return null;end if;
 if color not in ('red','orange','yellow','green','teal','blue','purple','pink') or color is null then return null;end if;
 g:=hero_collection_private.personal_gear(u);
 -- Safe account-owned SKU list only. No class source, wallet, XP or personal identifiers in a seat.
 style:=concat_ws(',',g->>'hair',g->>'outfit',g->>'pet',g->>'gear');
 return jsonb_build_object('characterId',h,'color',color,'item','none','rewards',style);
end$$;
revoke all on function hero_collection_private.hero_owned(uuid,text),hero_collection_private.personal_gear(uuid),hero_collection_private.safe_class_look(uuid,text,text) from public,anon,authenticated;

-- Private account journey, not a new wallet or grading engine.
-- A current link grants only the user's own active classroom results. Existing historical public
-- round rows are intentionally pruned, so public accuracy and non-rewarded public lifetime games are not fabricated.
create or replace function hero_collection_private.journey() returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare u uuid:=student_identity_private.current_user_id();r record;cls jsonb;cred public.desk_pins;
 d hero_collection_private.personal_defaults;w quest_rewards_private.wallets;
 classes jsonb:='[]';class_xp bigint:=0;public_xp bigint:=0;completed bigint:=0;graded bigint:=0;correct bigint:=0;
 class_completed bigint;class_graded bigint;class_correct bigint;public_earned bigint:=0;awards jsonb:='[]';total_xp bigint;level_no bigint;
begin
 if u is null then return '{"error":"Sign in with a verified account first."}';end if;
 if not student_identity_private.take_limit('hero-journey:'||student_identity_private.hash_code(u::text),30,clock_timestamp()) then return '{"error":"Please wait before refreshing progress."}';end if;
 delete from student_identity_private.limits where bucket like 'hero-journey:%' and until_at<clock_timestamp()-interval '5 minutes';
 for r in select l.id,l.owner,l.class_id,l.student from student_identity_private.links l
   where l.user_id=u and l.state='active' and not l.blocked and l.owner<>u order by l.owner,l.class_id,l.student
 loop
  select x.data into cls from public.desk_docs x where x.owner=r.owner and x.id=r.class_id and x.kind='class' for share;
  if not found or coalesce((cls->>'archived')::boolean,false) or not exists(select from jsonb_array_elements(case when jsonb_typeof(cls->'students')='array' then cls->'students' else '[]'::jsonb end) m where m->>'id'=r.student) then continue;end if;
  select p.* into cred from public.desk_pins p where p.owner=r.owner and p.class_id=r.class_id and p.student=r.student for share;
  if not found then continue;end if;
  perform 1 from student_identity_private.links l where l.id=r.id and l.owner=r.owner and l.class_id=r.class_id and l.student=r.student and l.user_id=u and l.state='active' and not l.blocked for share;
  if not found then continue;end if;
  -- Bounded recent results per verified class; only actual graded answers, no answer content or roster included.
  select count(*),coalesce(sum(a.graded),0),coalesce(sum(a.correct),0) into class_completed,class_graded,class_correct from (
    select (select count(*) from jsonb_each(coalesce(p->'answers','{}')) x where x.value->>'correct' in ('true','false')) graded,
           (select count(*) from jsonb_each(coalesce(p->'answers','{}')) x where x.value->>'correct'='true') correct
    from public.desk_games x cross join lateral jsonb_array_elements(x.players) p
    where x.owner=r.owner and x.roster->>'id'=r.class_id::text and x.phase='finished' and not x.archived and not x.guest_room
      and p->>'student'=r.student and exists(select from jsonb_each(coalesce(p->'answers','{}')) a where a.value->>'correct' in ('true','false'))
    order by coalesce(x.completed_at,x.created) desc,x.code limit 100
  ) a;
  class_xp:=class_xp+cred.xp;completed:=completed+class_completed;graded:=graded+class_graded;correct:=correct+class_correct;
  classes:=classes||jsonb_build_array(jsonb_build_object('linkId',r.id,'label',left(coalesce(cls->>'name','Class'),100),'xp',cred.xp,'coins',cred.coins,'recentCompleted',class_completed,'graded',class_graded,'correct',class_correct));
 end loop;
 select * into w from quest_rewards_private.wallets where user_id=u;
 public_xp:=coalesce(w.xp,0);
 select count(*) into public_earned from quest_rewards_private.results z where z.user_id=u and z.status='earned';
 total_xp:=class_xp+public_xp;level_no:=1+total_xp/200;
 if completed>0 then awards:=awards||'["First class quest"]'::jsonb;end if;
 if public_earned>0 then awards:=awards||'["First public reward"]'::jsonb;end if;
 if jsonb_array_length(classes)>=2 then awards:=awards||'["Class explorer"]'::jsonb;end if;
 if exists(select from hero_collection_private.receipts x where x.user_id=u and x.kind='hero') then awards:=awards||'["Hero collector"]'::jsonb;end if;
 if exists(select from hero_collection_private.receipts x where x.user_id=u and x.kind='cosmetic') then awards:=awards||'["Wardrobe unlocked"]'::jsonb;end if;
 if total_xp>=1000 then awards:=awards||'["Journey explorer"]'::jsonb;end if;
 select * into d from hero_collection_private.personal_defaults where user_id=u;
 return jsonb_build_object('account',u,'default',case when d.user_id is not null and hero_collection_private.hero_owned(u,d.hero) then jsonb_build_object('hero',d.hero,'gear',hero_collection_private.personal_gear(u)) else null end,
  'classes',classes,'public',jsonb_build_object('xp',public_xp,'coins',coalesce(w.coins,0),'rewardedMatches',public_earned),
  'journey',jsonb_build_object('xp',total_xp,'level',level_no,'nextXp',level_no*200,'recentClassCompleted',completed,'recentClassGraded',graded,'recentClassCorrect',correct,'verifiedQuests',completed+public_earned,'achievements',awards));
end$$;
revoke all on function hero_collection_private.journey() from public,anon,authenticated;
grant execute on function hero_collection_private.journey() to authenticated;
create or replace function public.quest_hero_journey() returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$select hero_collection_private.journey()$$;
revoke all on function public.quest_hero_journey() from public,anon,authenticated;
grant execute on function public.quest_hero_journey() to authenticated;

-- Bounded context-specific read/mutations. Public result contains only public-eligible render IDs,
-- never private Main Hero ID if it's ineligible, private gear, linked classes or ownership source.
create or replace function hero_collection_private.play(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare u uuid:=student_identity_private.current_user_id();kind text;h text;main_hero text;active_hero text;
 preview jsonb;reconciled jsonb;lk student_identity_private.links;over hero_collection_private.class_defaults;eligible jsonb;
 denied constant jsonb:='{"error":"Hero selection unavailable. Check your account or classroom link."}';
 registry constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut','bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas'];
begin
 if u is null or op not in ('read','set_main','set_class','clear_class') or op is null or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>1024
  or not coalesce((select enabled from hero_collection_private.play_settings where singleton),false) then return denied;end if;
 kind:=args->>'context';h:=args->>'hero';
 if kind not in ('class','public','solo') or kind is null then return denied;end if;
 if op='read' then
  if (args-'context'-'code'-'linkId')<>'{}' then return denied;end if;
 else
  if (args-'context'-'code'-'linkId'-'hero'-'expectedAccount')<>'{}' or args->>'expectedAccount' is distinct from u::text then return denied;end if;
 end if;
 if not student_identity_private.take_limit('hero-play:'||student_identity_private.hash_code(u::text),60,clock_timestamp()) then return denied;end if;
 delete from student_identity_private.limits where bucket like 'hero-play:%' and until_at<clock_timestamp()-interval '5 minutes';
 if kind='class' then
  if coalesce(args->>'code','')!~'^[0-9]{7}$' or coalesce(args->>'linkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return denied;end if;
  if op='read' then
   -- Reconcile verified legacy ownership before a new class choice; do this BEFORE admission locks.
   reconciled:=hero_collection_private.snapshot();if reconciled?'error' then return reconciled;end if;
  end if;
  preview:=student_identity_private.linked_room_request('preview',jsonb_build_object('code',args->>'code','linkId',args->>'linkId'));
  if preview->>'eligible' is distinct from 'true' then return denied;end if;
  select * into lk from student_identity_private.links l where l.id=(args->>'linkId')::uuid and l.user_id=u and l.state='active' and not l.blocked for share;
  if not found then return denied;end if;
  select coalesce(jsonb_agg(i),'[]') into eligible from unnest(registry) i where hero_collection_private.hero_owned(u,i);
 elsif args?'linkId' or args?'code' or op in ('set_class','clear_class') then return denied;
 elsif kind='solo' then
  if op='read' then reconciled:=hero_collection_private.snapshot();if reconciled?'error' then return reconciled;end if;end if;
  select coalesce(jsonb_agg(i),'[]') into eligible from unnest(registry) i where hero_collection_private.hero_owned(u,i);
 else
  select coalesce(jsonb_agg(i),'[]') into eligible from unnest(registry) i where quest_rewards_private.hero_allowed(u,i);
 end if;
 if op in ('set_main','set_class') and (jsonb_typeof(args->'hero') is distinct from 'string' or not coalesce(eligible?h,false)) then return denied;end if;
 if op='set_main' then
  -- Existing public wallet ownership is sound even if the person has never opened Vault.
  -- Import ONLY this verified public receipt, never reconcile or reveal private class ownership here.
  if kind='public' and quest_rewards_private.hero_cost(h)=30 then
   insert into hero_collection_private.receipts(source_kind,source_key,kind,sku,user_id)
    values('public',encode(sha256(convert_to(u::text,'UTF8')),'hex'),'hero',h,u) on conflict do nothing;
   if not hero_collection_private.hero_owned(u,h) then return denied;end if;
  end if;
  -- Update hero only; current verified ownership and gear are retained, class wallets untouched.
  insert into hero_collection_private.personal_defaults as d(user_id,hero,gear) values(u,h,'{}')
   on conflict(user_id) do update set hero=excluded.hero,updated_at=clock_timestamp();
 elsif op='set_class' then
  insert into hero_collection_private.class_defaults as d(user_id,link_id,verified_at,hero) values(u,lk.id,lk.verified_at,h)
   on conflict(user_id,link_id) do update set verified_at=excluded.verified_at,hero=excluded.hero,updated_at=clock_timestamp();
 elsif op='clear_class' then
  delete from hero_collection_private.class_defaults where user_id=u and link_id=lk.id and verified_at=lk.verified_at;
 end if;
 select d.hero into main_hero from hero_collection_private.personal_defaults d where d.user_id=u;
 main_hero:=coalesce(main_hero,'ot-deborah');
 if kind='public' then
  return jsonb_build_object('eligible',eligible,'mainEligible',coalesce(eligible?main_hero,false),'mainHero',case when eligible?main_hero then main_hero end,'selected',case when eligible?main_hero then main_hero else 'fox' end);
 end if;
 if kind='solo' then
  return jsonb_build_object('eligible',eligible,'mainHero',main_hero,'selected',case when eligible?main_hero then main_hero else 'ot-deborah' end,'gear',hero_collection_private.personal_gear(u));
 end if;
 select * into over from hero_collection_private.class_defaults o where o.user_id=u and o.link_id=lk.id and o.verified_at=lk.verified_at;
 active_hero:=case when eligible?over.hero then over.hero when eligible?main_hero then main_hero else 'ot-deborah' end;
 return jsonb_build_object('eligible',eligible,'mainHero',main_hero,'classHero',case when eligible?over.hero then over.hero end,'selected',active_hero,'gear',hero_collection_private.personal_gear(u));
end$$;
revoke all on function hero_collection_private.play(text,jsonb) from public,anon,authenticated;
grant execute on function hero_collection_private.play(text,jsonb) to authenticated;
create or replace function public.quest_hero_play(op text,args jsonb) returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$select hero_collection_private.play(op,args)$$;
revoke all on function public.quest_hero_play(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_hero_play(text,jsonb) to authenticated;

-- Reuse the existing, locked, verified linked admission and all its seat/recovery/scoring logic.
-- Only new linked seats requesting personalHero get the safe server-render snapshot.
do $patch$
declare src text;
 old text;new text;
begin
 src:=pg_get_functiondef('student_identity_private.linked_room_request(text,jsonb)'::regprocedure);
 if md5(src)<>'f6a1a9d0bf45bee6c4de1519cae1bfbe' then raise exception 'Unexpected exact linked-admission predecessor';end if;
 for old,new in select * from (values
 ($a$cls jsonb;member jsonb;seat jsonb;room_code text;$a$,$b$personal_look jsonb;existing_seat boolean:=false;cls jsonb;member jsonb;seat jsonb;room_code text;$b$),
 ($a$(args-'code'-'linkId'-'name'-'look'-'restore')$a$,$b$(args-'code'-'linkId'-'name'-'look'-'restore'-'personalHero')$b$),
 ($a$  if cred.retry>t then return denied;end if;$a$,$b$  if cred.retry>t then return denied;end if;
  if args?'personalHero' then
   if not coalesce((select enabled from hero_collection_private.play_settings where singleton),false) or jsonb_typeof(args->'personalHero') is distinct from 'string' then return denied;end if;
   existing_seat:=exists(select from jsonb_array_elements(g.players) p where p->>'student'=l.student and p?'token');
   if not existing_seat then
    personal_look:=hero_collection_private.safe_class_look(u,args->>'personalHero',args->'look'->>'color');
    if personal_look is null then return '{"error":"Choose an owned hero for this class."}';end if;
   end if;
  end if;$b$),
 ($a$'look',args->'look','restore',coalesce(args->'restore','false'::jsonb),'linkedProof',proof$a$,$b$'look',case when args?'personalHero' then jsonb_build_object('characterId','fox','color','blue','item','none') else args->'look' end,'restore',case when args?'personalHero' then 'false'::jsonb else coalesce(args->'restore','false'::jsonb) end,'linkedProof',proof$b$),
 ($a$  if not found then return denied;end if;
  insert into student_identity_private.room_access$a$,$b$  if not found then return denied;end if;
  if personal_look is not null and not existing_seat then
   update public.desk_games d set players=(select jsonb_agg(case when p->>'id'=seat->>'id' then p||jsonb_build_object('look',personal_look,'personal_hero',true) else p end order by n)
    from jsonb_array_elements(d.players) with ordinality a(p,n)) where d.code=room_code;
  end if;
  insert into student_identity_private.room_access$b$)
 ) v(old,new)
 loop
  if array_length(string_to_array(src,old),1) is distinct from 2 then raise exception 'Unexpected linked admission definition; no hero migration';end if;
  src:=replace(src,old,new);
 end loop;
 execute src;
 src:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 if md5(src)<>'5aa51ba1ea13bae0ed317e244ae9c849' then raise exception 'Unexpected exact room-engine predecessor';end if;
 for old,new in select * from (values
 ($a$ if op='equip' then
   if me is null or g.phase<>'lobby' then$a$,$b$ if op='equip' then
   if me->>'personal_hero'='true' then raise exception 'Personal hero is fixed for this quiz';end if;
   if me is null or g.phase<>'lobby' then$b$),
 ($a$'look',(p->'look')||coalesce(($a$,$b$'look',case when p->>'personal_hero'='true' then (p->'look')||jsonb_build_object('personalSnapshot',true) else (p->'look')||coalesce(($b$),
 ($a$    ) visible),'{}'::jsonb),'team',p->'team'$a$,$b$    ) visible),'{}'::jsonb) end,'team',p->'team'$b$)
 ) v(old,new)
 loop
  if array_length(string_to_array(src,old),1) is distinct from 2 then raise exception 'Unexpected room engine definition; no hero migration';end if;
  src:=replace(src,old,new);
 end loop;
 execute src;
end $patch$;
commit;
