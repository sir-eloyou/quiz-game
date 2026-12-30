-- REVIEW ONLY: account personal default + server-priced atomic purchase using ONE verified class wallet.
-- Phase 1 receipts remain authoritative; no changes to public wallet, gameplay, legacy equip, grades or rankings.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table if not exists hero_collection_private.personal_defaults(
 user_id uuid primary key references auth.users(id) on delete cascade,
 hero text not null check(length(hero) between 1 and 80),
 gear jsonb not null default '{}'::jsonb check(jsonb_typeof(gear)='object' and pg_column_size(gear)<=1024),
 updated_at timestamptz not null default clock_timestamp()
);
alter table hero_collection_private.personal_defaults enable row level security;
revoke all on hero_collection_private.personal_defaults from public,anon,authenticated;
-- Immutable debit audit for new purchases only. Source receipt is the canonical entitlement;
-- no extra inventory, class/student identifier, or stored balance is introduced.
create table if not exists hero_collection_private.purchase_events(
 source_kind text not null default 'class' check(source_kind='class'),
 source_key text not null,
 kind text not null,sku text not null,charged_coins int not null check(charged_coins>0),
 purchased_at timestamptz not null default clock_timestamp(),
 primary key(source_kind,source_key,kind,sku),
 foreign key(source_kind,source_key,kind,sku) references hero_collection_private.receipts(source_kind,source_key,kind,sku)
);
alter table hero_collection_private.purchase_events enable row level security;
revoke all on hero_collection_private.purchase_events from public,anon,authenticated;
-- Server-owned price/slot registry matches the existing live class shop, not client input.
create or replace function hero_collection_private.cosmetic_price(v text) returns table(slot text,price integer)
language sql immutable set search_path=pg_catalog,pg_temp as $$
 select c.slot,c.price from (values
 ('puff','pet',35),('ember','pet',50),('orbit','gear',20),('comet','hair',25),('mantle','outfit',40),
 ('peace-dove','pet',35),('little-lamb','pet',45),('desert-sparrow','pet',40),('olive-wreath','hair',25),
 ('lily-crown','hair',35),('sapphire-band','hair',35),('jordan-blue','outfit',40),('cedar-green','outfit',40),
 ('scarlet-sash','outfit',45),('dawn-rays','gear',30),('bethlehem-star','gear',40),('night-sky','gear',45)
 ) c(sku,slot,price) where c.sku=v
$$;
revoke all on function hero_collection_private.cosmetic_price(text) from public,anon,authenticated;
create or replace function hero_collection_private.manage(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 u uuid:=student_identity_private.current_user_id();
 denied constant jsonb:='{"error":"This class wallet is unavailable. Reconnect your class if needed."}';
 item_kind text;wanted_sku text;slot_name text;cost integer;
 link_id uuid;l student_identity_private.links;c public.desk_pins;cls jsonb;
 source_id text;reconciled jsonb;saved hero_collection_private.personal_defaults;
 h text;g jsonb;entry record;class_list jsonb;inserted int;
begin
 if u is null then return '{"error":"Sign in with a verified account first."}';end if;
 if op not in ('read','buy','save') or op is null or jsonb_typeof(args) is distinct from 'object'
    or pg_column_size(args)>1536 then return '{"error":"Invalid collection request."}';end if;
 if op='read' and args<>'{}'::jsonb then return '{"error":"Invalid collection request."}';end if;
 -- Client account is an expected-session assertion only; auth.uid/current session determine all access.
 if op in ('buy','save') and (jsonb_typeof(args->'expectedAccount') is distinct from 'string' or args->>'expectedAccount' is distinct from u::text)
   then return '{"error":"Sign in again before making collection changes."}';end if;
 if op='buy' then
   if (args-'linkId'-'kind'-'sku'-'expectedAccount')<>'{}'::jsonb or jsonb_typeof(args->'linkId') is distinct from 'string'
       or coalesce(args->>'linkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(args->'sku') is distinct from 'string' or jsonb_typeof(args->'kind') is distinct from 'string'
       then return denied;end if;
   item_kind:=args->>'kind';wanted_sku:=args->>'sku';link_id:=(args->>'linkId')::uuid;
   if item_kind='hero' then cost:=quest_rewards_private.hero_cost(wanted_sku);
   elsif item_kind='cosmetic' then select price,slot into cost,slot_name from hero_collection_private.cosmetic_price(wanted_sku);
   end if;
   if cost is null or cost<=0 then return '{"error":"Choose a valid paid collection item."}';end if;
 elsif op='save' then
   if (args-'hero'-'gear'-'expectedAccount')<>'{}'::jsonb or jsonb_typeof(args->'hero') is distinct from 'string' or jsonb_typeof(args->'gear') is distinct from 'object'
     then return '{"error":"Choose an available hero and owned cosmetics."}';end if;
   h:=args->>'hero';g:=args->'gear';
   if quest_rewards_private.hero_cost(h) is null then return '{"error":"Choose an available hero and owned cosmetics."}';end if;
   for entry in select key,value from jsonb_each(g) loop
     if jsonb_typeof(entry.value) is distinct from 'string' or not exists(select 1 from hero_collection_private.cosmetic_price(entry.value#>>'{}') x where x.slot=entry.key)
      then return '{"error":"Choose an available hero and owned cosmetics."}';end if;
   end loop;
 end if;
 -- Existing Phase 1 refresh performs verified reconciliation and serializes operations PER account.
 -- This lock remains held through this entire transaction and prevents double-debits across classes.
 reconciled:=hero_collection_private.snapshot();
 if reconciled?'error' then return reconciled;end if;
 if op='buy' then
   select * into l from student_identity_private.links x where x.id=link_id and x.user_id=u and x.state='active' and not x.blocked and x.owner<>u;
   if not found then return denied;end if;
   select data into cls from public.desk_docs where owner=l.owner and id=l.class_id and kind='class' for share;
   if not found or coalesce((cls->>'archived')::boolean,false)
      or not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(cls->'students')='array' then cls->'students' else '[]'::jsonb end)m where m->>'id'=l.student)
     then return denied;end if;
   -- Same verified class→PIN→link order; update only this exact locked, reverified wallet row.
   select * into c from public.desk_pins p where p.owner=l.owner and p.class_id=l.class_id and p.student=l.student for update;
   if not found then return denied;end if;
   perform 1 from student_identity_private.links x where x.id=link_id and x.user_id=u and x.owner=c.owner and x.class_id=c.class_id and x.student=c.student and x.state='active' and not x.blocked for share;
   if not found then return denied;end if;
   if exists(select 1 from hero_collection_private.receipts r where r.user_id=u and r.kind=item_kind and r.sku=wanted_sku)
      then return jsonb_build_object('ok',true,'alreadyOwned',true,'charged',0,'coins',c.coins);end if;
   source_id:=encode(sha256(convert_to(jsonb_build_array(c.owner,c.class_id,c.student)::text,'UTF8')),'hex');
   -- A previously reserved source belonging to another or deleted account is never transferred or charged.
   if exists(select 1 from hero_collection_private.receipts r where r.source_kind='class' and r.source_key=source_id and r.kind=item_kind and r.sku=wanted_sku)
      then return '{"error":"This item has a previous ownership claim. No coins were charged."}';end if;
   -- Existing owned source should already reconcile. If a concurrent legacy shop changed it, fail closed and refresh.
   if (item_kind='hero' and wanted_sku=any(c.unlocked)) or (item_kind='cosmetic' and wanted_sku=any(c.inventory))
      then return '{"error":"Ownership changed. Refresh your collection before purchasing."}';end if;
   if c.coins<cost then return '{"error":"Not enough coins in this class wallet."}';end if;
   insert into hero_collection_private.receipts(source_kind,source_key,kind,sku,user_id) values('class',source_id,item_kind,wanted_sku,u) on conflict do nothing;
   get diagnostics inserted=row_count;
   if inserted<>1 then return '{"error":"Ownership changed. No coins were charged."}';end if;
   -- Source wallet records ownership too, so the legacy class shop cannot debit the same source again.
   -- Equipped/look/gear, grades, XP, other classes, and public wallet are unchanged.
   update public.desk_pins p set coins=c.coins-cost,
     unlocked=case when item_kind='hero' then array_append(c.unlocked,wanted_sku) else c.unlocked end,
     inventory=case when item_kind='cosmetic' then array_append(c.inventory,wanted_sku) else c.inventory end
    where p.owner=c.owner and p.class_id=c.class_id and p.student=c.student and p.coins=c.coins;
   get diagnostics inserted=row_count;
   if inserted<>1 then raise exception 'Wallet changed; transaction rolled back';end if;
   insert into hero_collection_private.purchase_events(source_kind,source_key,kind,sku,charged_coins) values('class',source_id,item_kind,wanted_sku,cost);
   return jsonb_build_object('ok',true,'charged',cost,'coins',c.coins-cost);
 elsif op='save' then
   if quest_rewards_private.hero_cost(h)>0 and not exists(select 1 from hero_collection_private.receipts r where r.user_id=u and r.kind='hero' and r.sku=h)
    then return '{"error":"Choose an available hero and owned cosmetics."}';end if;
   for entry in select key,value from jsonb_each_text(g) loop
     if not exists(select 1 from hero_collection_private.receipts r where r.user_id=u and r.kind='cosmetic' and r.sku=entry.value)
       then return '{"error":"Choose an available hero and owned cosmetics."}';end if;
   end loop;
   insert into hero_collection_private.personal_defaults as d(user_id,hero,gear) values(u,h,g)
    on conflict(user_id) do update set hero=excluded.hero,gear=excluded.gear,updated_at=clock_timestamp();
   return jsonb_build_object('ok',true,'default',jsonb_build_object('hero',h,'gear',g));
 end if;
 -- Read only the authenticated user's verified class names and current coin balance for the explicit payer selection.
 -- The private response includes an opaque link ID, no student name/ID, class ID, teacher, grade, roster or public balance.
 select coalesce(jsonb_agg(jsonb_build_object('linkId',x.id,'label',left(coalesce(d.data->>'name','Class'),100),'coins',p.coins)
  order by d.data->>'name',x.id),'[]') into class_list from student_identity_private.links x
 join public.desk_docs d on d.owner=x.owner and d.id=x.class_id and d.kind='class'
 join public.desk_pins p on p.owner=x.owner and p.class_id=x.class_id and p.student=x.student
 where x.user_id=u and x.state='active' and not x.blocked and x.owner<>u
  and not coalesce((d.data->>'archived')::boolean,false)
  and exists(select 1 from jsonb_array_elements(case when jsonb_typeof(d.data->'students')='array' then d.data->'students' else '[]'::jsonb end)m where m->>'id'=x.student);
 select * into saved from hero_collection_private.personal_defaults where user_id=u;
 return reconciled||jsonb_build_object('account',u,'classes',class_list,
  'default',case when found then jsonb_build_object('hero',saved.hero,'gear',saved.gear) else null end);
end$$;
revoke all on function hero_collection_private.manage(text,jsonb) from public,anon,authenticated;
grant execute on function hero_collection_private.manage(text,jsonb) to authenticated;
create or replace function public.quest_hero_collection_manage(op text,args jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $$select hero_collection_private.manage(op,args)$$;
revoke all on function public.quest_hero_collection_manage(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_hero_collection_manage(text,jsonb) to authenticated;
commit;
