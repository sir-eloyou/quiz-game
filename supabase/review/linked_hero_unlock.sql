-- REVIEW ONLY: add linked student hero unlock/equip, no new wallet or table.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $guard$
declare room_src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 old_wrapper text:=pg_get_functiondef('student_identity_private.linked_rewards_request(text,jsonb)'::regprocedure);
begin
 if position($catalog$ starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas'];$catalog$ in room_src)=0 
 or position($catalog$ collectibles constant text[]:=array['bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun'];$catalog$ in room_src)=0
 or position($rule$   cost:=case when hero=any(starters) then 0 when hero=any(collectibles) then 30 end;
   if cost is null or length((args->'look')::text)>180
     or (args->'look')-array['characterId','color','item','hair','outfit','face']::text[] <> '{}'::jsonb
     or ((args->'look') ? 'face' and (
       jsonb_typeof(args->'look'->'face') is distinct from 'string'
       or (args->'look'->>'face') !~ '^[0-4]{4}[0-3][0-4]$'
     ))
     or coalesce(args->'look'->>'color','') not in ('red','orange','yellow','green','teal','blue','purple','pink')
     or coalesce(args->'look'->>'item','') not in ('none','hat','glasses','crown','halo','phones')
     or coalesce(args->'look'->>'hair','short') not in ('short','buns','tails','spikes')
     or coalesce(args->'look'->>'outfit','hoodie') not in ('hoodie','armor','scarf','suit')
   then raise exception 'Invalid avatar'; end if;
$rule$ in room_src)=0 then raise exception 'Legacy lobby hero catalog/validation changed; no migration';end if;
 if old_wrapper is distinct from $old$CREATE OR REPLACE FUNCTION student_identity_private.linked_rewards_request(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
 u uuid:=student_identity_private.current_user_id(); t timestamptz:=clock_timestamp(); 
 denied constant jsonb:='{"error":"Linked class rewards unavailable. Reconnect your class or use Student ID and PIN."}';
 l student_identity_private.links; cred public.desk_pins; cls jsonb; member jsonb; selected uuid; result jsonb; canonical jsonb;
begin
 if u is null or op is null or op not in ('read','claim','buy','wear','remove') or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>512 then return denied; end if;
 if coalesce(args->>'linkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return denied;end if;
 selected:=(args->>'linkId')::uuid;
 if (op='read' and (args-'linkId')<>'{}'::jsonb)
   or (op='claim' and (args-'linkId'-'item'-'day')<>'{}'::jsonb)
   or (op in ('buy','wear','remove') and (args-'linkId'-'item')<>'{}'::jsonb) then return denied;end if;
 if op='claim' and (coalesce(args->>'item','') not in ('finish','correct','streak') or coalesce(args->>'day','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then return denied;end if;
 if op in('buy','wear','remove') and coalesce(args->>'item','') not in ('comet','mantle','orbit','puff','ember') then return denied;end if;
 if not student_identity_private.take_limit('rewards:'||student_identity_private.hash_code(u::text),60,t) then return '{"error":"Please wait before opening rewards again."}'; end if;
 delete from student_identity_private.limits where bucket like 'rewards:%' and until_at<t-interval '5 minutes';
 select * into l from student_identity_private.links x where x.id=selected and x.user_id=u and x.state='active' and not x.blocked;
 if not found then return denied;end if;
 select data into cls from public.desk_docs where owner=l.owner and id=l.class_id and kind='class' for share;
 if not found or coalesce((cls->>'archived')::boolean,false) then return denied;end if;
 select m into member from jsonb_array_elements(cls->'students') m where m->>'id'=l.student;
 if not found then return denied;end if;
 select * into cred from public.desk_pins where owner=l.owner and class_id=l.class_id and student=l.student for update;
 if not found then return denied;end if;
 select * into l from student_identity_private.links x where x.id=selected and x.user_id=u and x.owner=cred.owner and x.class_id=cred.class_id and x.student=cred.student and x.state='active' and not x.blocked for share;
 if not found then return denied;end if;
 -- PIN version changes revoke the link in the existing verified reset trigger; lock links & credential across all reads/writes.
 canonical:=case when op='read' then '{}'::jsonb else jsonb_build_object('action',op,'item',args->>'item','day',args->>'day') end;
 result:=classroom_private.student_progress_core(cred,cls->>'name',cls->'students',canonical);
 if result?'error' then return result;end if;
 return result||jsonb_build_object('studentName',member->>'name');
end $function$
$old$ then raise exception 'Linked rewards admission changed; no migration';end if;
end $guard$;
create function classroom_private.hero_shop_cost(look jsonb) returns integer
language plpgsql immutable set search_path=pg_catalog,pg_temp as $hero$
declare
 hero text:=look->>'characterId';cost integer;
 starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas'];
 collectibles constant text[]:=array['bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun'];
begin
 if jsonb_typeof(look) is distinct from 'object' or jsonb_typeof(look->'characterId') is distinct from 'string' then return null;end if;
   cost:=case when hero=any(starters) then 0 when hero=any(collectibles) then 30 end;
   if cost is null or length((look)::text)>180
     or (look)-array['characterId','color','item','hair','outfit','face']::text[] <> '{}'::jsonb
     or ((look) ? 'face' and (
       jsonb_typeof(look->'face') is distinct from 'string'
       or (look->>'face') !~ '^[0-4]{4}[0-3][0-4]$'
     ))
     or coalesce(look->>'color','') not in ('red','orange','yellow','green','teal','blue','purple','pink')
     or coalesce(look->>'item','') not in ('none','hat','glasses','crown','halo','phones')
     or coalesce(look->>'hair','short') not in ('short','buns','tails','spikes')
     or coalesce(look->>'outfit','hoodie') not in ('hoodie','armor','scarf','suit')
   then return null; end if;

 return cost;
end $hero$;
revoke all on function classroom_private.hero_shop_cost(jsonb) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION student_identity_private.linked_rewards_request(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
 u uuid:=student_identity_private.current_user_id(); t timestamptz:=clock_timestamp(); 
 denied constant jsonb:='{"error":"Linked class rewards unavailable. Reconnect your class or use Student ID and PIN."}';
 l student_identity_private.links; cred public.desk_pins; cls jsonb; member jsonb; selected uuid; result jsonb; canonical jsonb; hero text; cost integer; wanted jsonb;
begin
 if u is null or op is null or op not in ('read','claim','buy','wear','remove','unlock_hero','equip_hero') or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>512 then return denied; end if;
 if coalesce(args->>'linkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return denied;end if;
 selected:=(args->>'linkId')::uuid;
 if (op='read' and (args-'linkId')<>'{}'::jsonb)
   or (op='claim' and (args-'linkId'-'item'-'day')<>'{}'::jsonb)
   or (op in ('buy','wear','remove') and (args-'linkId'-'item')<>'{}'::jsonb)
   or (op in ('unlock_hero','equip_hero') and (args-'linkId'-'look')<>'{}'::jsonb) then return denied;end if;
 if op in ('unlock_hero','equip_hero') then
    wanted:=args->'look';
    cost:=classroom_private.hero_shop_cost(wanted);
    if cost is null then return '{"error":"Choose a valid class hero."}';end if;
    hero:=wanted->>'characterId';
 end if;
 if op='claim' and (coalesce(args->>'item','') not in ('finish','correct','streak') or coalesce(args->>'day','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then return denied;end if;
 if op in('buy','wear','remove') and coalesce(args->>'item','') not in ('comet','mantle','orbit','puff','ember') then return denied;end if;
 if not student_identity_private.take_limit('rewards:'||student_identity_private.hash_code(u::text),60,t) then return '{"error":"Please wait before opening rewards again."}'; end if;
 delete from student_identity_private.limits where bucket like 'rewards:%' and until_at<t-interval '5 minutes';
 select * into l from student_identity_private.links x where x.id=selected and x.user_id=u and x.state='active' and not x.blocked;
 if not found then return denied;end if;
 select data into cls from public.desk_docs where owner=l.owner and id=l.class_id and kind='class' for share;
 if not found or coalesce((cls->>'archived')::boolean,false) then return denied;end if;
 select m into member from jsonb_array_elements(cls->'students') m where m->>'id'=l.student;
 if not found then return denied;end if;
 select * into cred from public.desk_pins where owner=l.owner and class_id=l.class_id and student=l.student for update;
 if not found then return denied;end if;
 select * into l from student_identity_private.links x where x.id=selected and x.user_id=u and x.owner=cred.owner and x.class_id=cred.class_id and x.student=cred.student and x.state='active' and not x.blocked for share;
 if not found then return denied;end if;
 -- PIN version changes revoke the link in the existing verified reset trigger; lock links & credential across all reads/writes.
 if op in ('unlock_hero','equip_hero') then
   if cost>0 and not hero=any(cred.unlocked) then
     if op<>'unlock_hero' or cred.coins<cost then return '{"error":"Hero locked or not enough class coins."}';end if;
     cred.coins:=cred.coins-cost;
     cred.unlocked:=array_append(cred.unlocked,hero);
   end if;
   -- Existing wallet row is locked, so replay/concurrent unlock cannot charge twice. Active game seats never change here.
   cred.equipped:=wanted;
   update public.desk_pins set coins=cred.coins,unlocked=cred.unlocked,equipped=cred.equipped
    where owner=cred.owner and class_id=cred.class_id and student=cred.student;
 end if;
 canonical:=case when op in ('read','unlock_hero','equip_hero') then '{}'::jsonb else jsonb_build_object('action',op,'item',args->>'item','day',args->>'day') end;
 result:=classroom_private.student_progress_core(cred,cls->>'name',cls->'students',canonical);
 if result?'error' then return result;end if;
 return result||jsonb_build_object('studentName',member->>'name');
end $function$;

-- The existing public authenticated RPC and private wrapper privileges remain unchanged.
commit;
