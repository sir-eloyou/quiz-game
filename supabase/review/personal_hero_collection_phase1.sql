-- Phase 1 REVIEW ONLY. New account entitlement receipts; existing wallets and equipment untouched.
-- Receipt source identity remains reserved on account deletion (user_id becomes null); prevents reassignment reclaims.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create schema if not exists hero_collection_private;
revoke all on schema hero_collection_private from public,anon,authenticated;
grant usage on schema hero_collection_private to authenticated;
create table if not exists hero_collection_private.receipts(
 source_kind text not null check(source_kind in ('class','public')),
 source_key text not null check(length(source_key)=64),
 kind text not null check(kind in ('hero','cosmetic')),
 sku text not null check(length(sku) between 1 and 80),
 user_id uuid references auth.users(id) on delete set null,
 detected_at timestamptz not null default clock_timestamp(),
 primary key(source_kind,source_key,kind,sku),
 check(source_kind<>'public' or kind='hero')
);
create index if not exists hero_collection_owner on hero_collection_private.receipts(user_id,kind,sku) where user_id is not null;
alter table hero_collection_private.receipts enable row level security;
revoke all on hero_collection_private.receipts from public,anon,authenticated;
-- Per verified user only; independent rate limiter, no class or wallet mutations.
create table if not exists hero_collection_private.refresh_limits(
 user_id uuid primary key references auth.users(id) on delete cascade,
 until_at timestamptz not null,hits int not null check(hits>=0)
);
alter table hero_collection_private.refresh_limits enable row level security;
revoke all on hero_collection_private.refresh_limits from public,anon,authenticated;
create or replace function hero_collection_private.snapshot() returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 u uuid:=student_identity_private.current_user_id();
 t timestamptz:=clock_timestamp();
 count_limit int; rowlink record; cls jsonb; c public.desk_pins; w quest_rewards_private.wallets;
 source_id text; result jsonb; item text;
begin
 if u is null then return '{"error":"Sign in with a verified account first."}';end if;
 -- Serializes own refreshes and bounds expensive scans; never locks another account's wallet.
 insert into hero_collection_private.refresh_limits as r values(u,t+interval '1 minute',1)
 on conflict(user_id) do update set hits=case when r.until_at<=t then 1 else least(r.hits+1,1000) end,
 until_at=case when r.until_at<=t then t+interval '1 minute' else r.until_at end
 returning hits into count_limit;
 if count_limit>12 then return '{"error":"Please wait before refreshing your collection."}';end if;
 -- Same class -> PIN -> current verified link lock order as identity/rewards.
 for rowlink in select l.id,l.owner,l.class_id,l.student from student_identity_private.links l
   where l.user_id=u and l.state='active' and not l.blocked and l.owner<>u order by l.owner,l.class_id,l.student
 loop
   select d.data into cls from public.desk_docs d where d.owner=rowlink.owner and d.id=rowlink.class_id and d.kind='class' for share;
   if not found or coalesce((cls->>'archived')::boolean,false)
      or not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(cls->'students')='array' then cls->'students' else '[]'::jsonb end)m where m->>'id'=rowlink.student)
   then continue;end if;
   select p.* into c from public.desk_pins p where p.owner=rowlink.owner and p.class_id=rowlink.class_id and p.student=rowlink.student for share;
   if not found then continue;end if;
   perform 1 from student_identity_private.links l where l.id=rowlink.id and l.owner=rowlink.owner and l.class_id=rowlink.class_id
      and l.student=rowlink.student and l.user_id=u and l.state='active' and not l.blocked for share;
   if not found then continue;end if;
   -- Stable provenance across PIN reset, relink, or link row recreation; no raw student/class identifiers stored.
   source_id:=encode(sha256(convert_to(jsonb_build_array(rowlink.owner,rowlink.class_id,rowlink.student)::text,'UTF8')),'hex');
   for item in select distinct a from unnest(c.unlocked) a where quest_rewards_private.hero_cost(a)=30 loop
     insert into hero_collection_private.receipts(source_kind,source_key,kind,sku,user_id) values('class',source_id,'hero',item,u)
       on conflict do nothing;
   end loop;
   for item in select distinct a from unnest(c.inventory) a where a in (
    'puff','ember','orbit','comet','mantle','peace-dove','little-lamb','desert-sparrow','olive-wreath','lily-crown','sapphire-band',
    'jordan-blue','cedar-green','scarlet-sash','dawn-rays','bethlehem-star','night-sky') loop
     insert into hero_collection_private.receipts(source_kind,source_key,kind,sku,user_id) values('class',source_id,'cosmetic',item,u)
       on conflict do nothing;
   end loop;
 end loop;
 select * into w from quest_rewards_private.wallets where user_id=u for share;
 if found then
   source_id:=encode(sha256(convert_to(u::text,'UTF8')),'hex');
   for item in select distinct a from unnest(w.unlocked) a where quest_rewards_private.hero_cost(a)=30 loop
     insert into hero_collection_private.receipts(source_kind,source_key,kind,sku,user_id) values('public',source_id,'hero',item,u)
       on conflict do nothing;
   end loop;
 end if;
 -- One entitlement per SKU in response; source kind only, never student/class name, identifiers, wallet, grades, provenance key.
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'sku',sku,'sources',sources,'firstVerifiedAt',first_verified) order by kind,sku),'[]') into result
 from (select r.kind,r.sku,jsonb_agg(distinct r.source_kind order by r.source_kind) sources,min(r.detected_at) first_verified
       from hero_collection_private.receipts r where r.user_id=u group by r.kind,r.sku) owned;
 return jsonb_build_object('items',result);
end$$;
revoke all on function hero_collection_private.snapshot() from public,anon,authenticated;
grant execute on function hero_collection_private.snapshot() to authenticated;
create or replace function public.quest_hero_collection() returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $$select hero_collection_private.snapshot()$$;
revoke all on function public.quest_hero_collection() from public,anon,authenticated;
grant execute on function public.quest_hero_collection() to authenticated;
commit;
