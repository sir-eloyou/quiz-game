-- Review only. Add cosmetic SKUs to the existing row-locked class wallet.
-- No table, auth or privilege changes; public rewards stay isolated.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $migration$
declare
 core regprocedure:='classroom_private.student_progress_core(public.desk_pins,text,jsonb,jsonb)'::regprocedure;
 linked regprocedure:='student_identity_private.linked_rewards_request(text,jsonb)'::regprocedure;
 src text;
 old_catalog constant text:=$old$      ('comet','hair',25),('mantle','outfit',40),('orbit','gear',20),
      ('puff','pet',35),('ember','pet',50)$old$;
 new_catalog constant text:=$new$      ('comet','hair',25),('mantle','outfit',40),('orbit','gear',20),
      ('puff','pet',35),('ember','pet',50),
      ('peace-dove','pet',35),('little-lamb','pet',45),('desert-sparrow','pet',40),
      ('olive-wreath','hair',25),('lily-crown','hair',35),('sapphire-band','hair',35),
      ('jordan-blue','outfit',40),('cedar-green','outfit',40),('scarlet-sash','outfit',45),
      ('dawn-rays','gear',30),('bethlehem-star','gear',40),('night-sky','gear',45)$new$;
 old_allow constant text:=$old$not in ('comet','mantle','orbit','puff','ember')$old$;
 new_allow constant text:=$new$not in ('comet','mantle','orbit','puff','ember','peace-dove','little-lamb','desert-sparrow','olive-wreath','lily-crown','sapphire-band','jordan-blue','cedar-green','scarlet-sash','dawn-rays','bethlehem-star','night-sky')$new$;
begin
 src:=pg_get_functiondef(core);
 if position(new_catalog in src)=0 then
   if array_length(string_to_array(src,old_catalog),1) is distinct from 2
      or position('cred.coins:=cred.coins-cost' in src)=0
      or position('if not item=any(cred.inventory)' in src)=0
      or position('where owner=cred.owner and class_id=cred.class_id and student=sid' in src)=0 then
     raise exception 'Unexpected reward engine; no catalog change';
   end if;
   execute replace(src,old_catalog,new_catalog);
 elsif array_length(string_to_array(src,new_catalog),1) is distinct from 2 then raise exception 'Ambiguous cosmetic catalog'; end if;
 src:=pg_get_functiondef(linked);
 if position(new_allow in src)=0 then
   if array_length(string_to_array(src,old_allow),1) is distinct from 2
      or position('student_identity_private.current_user_id()' in src)=0
      or position('x.user_id=u' in src)=0 or position('for update' in src)=0
      or position('classroom_private.student_progress_core' in src)=0 then
     raise exception 'Unexpected linked reward admission; no catalog change';
   end if;
   execute replace(src,old_allow,new_allow);
 elsif array_length(string_to_array(src,new_allow),1) is distinct from 2 then raise exception 'Ambiguous cosmetic allowlist'; end if;
 -- Reject attempted direct private calls and make no grants.
 if has_function_privilege('anon',core,'EXECUTE') or has_function_privilege('authenticated',core,'EXECUTE') then
   raise exception 'Unexpected private reward engine privileges';
 end if;
end $migration$;
commit;
