-- REVIEW ONLY: linked classroom admission; preserve original engine and legacy PIN route.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table student_identity_private.room_join_proofs(
 proof_hash text primary key check(length(proof_hash)=64),room_code text not null,
 owner uuid not null,class_id uuid not null,student text not null,user_id uuid not null,
 link_id uuid not null,pin_version text not null check(length(pin_version)=64),verified_at timestamptz not null,expires_at timestamptz not null
);
create table student_identity_private.room_access(
 room_code text not null references public.desk_games(code) on delete cascade,
 link_id uuid not null references student_identity_private.links(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 student text not null,seat_id uuid not null,pin_version text not null check(length(pin_version)=64),
 verified_at timestamptz not null,joined_at timestamptz not null default clock_timestamp(),
 primary key(room_code,link_id),unique(room_code,student)
);
alter table student_identity_private.room_join_proofs enable row level security;
alter table student_identity_private.room_access enable row level security;
revoke all on student_identity_private.room_join_proofs,student_identity_private.room_access from public,anon,authenticated;
-- Internal only. A proof is inaccessible to browser/API roles, random, bound to current account+room+class+student+PIN version,
-- consumed within the issuing transaction, and never returned to a client. A fake linkedProof cannot waive PIN validation.
create function student_identity_private.consume_room_proof(proof text,room_code text,teacher uuid,clazz uuid,sid text,pin_version text) returns boolean
language plpgsql set search_path=pg_catalog,pg_temp as $$
declare u uuid:=student_identity_private.current_user_id();removed int;
begin
 if u is null or coalesce(proof,'')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false;end if;
 delete from student_identity_private.room_join_proofs p
  where p.proof_hash=student_identity_private.hash_code('room-proof:'||lower(proof))
    and p.room_code=consume_room_proof.room_code and p.owner=teacher and p.class_id=clazz and p.student=sid
    and p.user_id=u and p.pin_version=consume_room_proof.pin_version and p.expires_at>clock_timestamp()
    and exists(select 1 from student_identity_private.links l where l.id=p.link_id and l.owner=p.owner
     and l.class_id=p.class_id and l.student=p.student and l.user_id=u and l.state='active' and not l.blocked
     and l.verified_at=p.verified_at);
 get diagnostics removed=row_count;return removed=1;
end$$;
revoke all on function student_identity_private.consume_room_proof(text,text,uuid,uuid,text,text) from public,anon,authenticated;

-- Guarded two-anchor patch only. The existing room engine retains hero validation, lock order, seat uniqueness,
-- team assignment, grade scoring, host permissions, and original PIN retry logic. No public privilege change.
do $migration$
declare src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 pre text:=$pre$ if op='join' then
   select p.* into checked from public.desk_games d$pre$;
 pin text:=$pin$   if (case when mismatch is not null and checked.owner=credential.owner
       and checked.class_id=credential.class_id and checked.student=credential.student
       and checked.hash=credential.hash then mismatch else extensions.crypt(coalesce(args->>'pin',''),credential.hash) is distinct from credential.hash end) then$pin$;
begin
 if array_length(string_to_array(src,pre),1) is distinct from 2 or array_length(string_to_array(src,pin),1) is distinct from 2 then raise exception 'Unexpected classroom engine definition: linked admission cancelled';end if;
 src:=replace(src,pre,$new$ if op='join' and not(args ? 'linkedProof') then
   select p.* into checked from public.desk_games d$new$);
 src:=replace(src,pin,$new$   if args ? 'linkedProof' then
     if not student_identity_private.consume_room_proof(args->>'linkedProof',g.code,g.owner,(g.roster->>'id')::uuid,sid,
       student_identity_private.hash_code('pin-version:'||credential.hash)) then
       return '{"error":"Check your ID and PIN or try again later"}';
     end if;
   elsif (case when mismatch is not null and checked.owner=credential.owner
       and checked.class_id=credential.class_id and checked.student=credential.student
       and checked.hash=credential.hash then mismatch else extensions.crypt(coalesce(args->>'pin',''),credential.hash) is distinct from credential.hash end) then$new$);
 execute src;
end $migration$;

create function student_identity_private.linked_room_request(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
<<request_scope>>
declare
 u uuid:=student_identity_private.current_user_id();t timestamptz:=clock_timestamp();
 denied constant jsonb:='{"error":"Linked classroom access unavailable. Check the room code or use Student ID and PIN."}';
 g public.desk_games; l student_identity_private.links;cred public.desk_pins;binding student_identity_private.room_access;
 cls jsonb;member jsonb;seat jsonb;room_code text;selected uuid;proof uuid;pin_version text;engine_args jsonb;result jsonb;token text;
begin
 if u is null or op is null or op not in ('preview','join','state','answer','power','signal','equip') or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>6500 then return denied;end if;
 room_code:=trim(coalesce(args->>'code',''));
 if room_code!~'^[0-9]{7}$' or (args?'linkId' and coalesce(args->>'linkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then return denied;end if;
 if args?'linkId' then selected:=(args->>'linkId')::uuid;end if;
 if op<>'preview' and selected is null then return denied;end if;
 if (op='preview' and (args-'code'-'linkId')<>'{}'::jsonb)
 or (op='join' and (args-'code'-'linkId'-'name'-'look'-'restore')<>'{}'::jsonb)
 or (op='state' and (args-'code'-'linkId')<>'{}'::jsonb)
 or (op='answer' and (args-'code'-'linkId'-'idx'-'answer')<>'{}'::jsonb)
 or (op='power' and (args-'code'-'linkId'-'idx'-'power')<>'{}'::jsonb)
 or (op='signal' and (args-'code'-'linkId'-'count')<>'{}'::jsonb)
 or (op='equip' and (args-'code'-'linkId'-'look')<>'{}'::jsonb) then return denied;end if;
 if op='preview' or op='join' then
   if not student_identity_private.take_limit('room:admission:'||student_identity_private.hash_code(u::text),30,t) then return denied;end if;
 else
   if not student_identity_private.take_limit('room:play:'||student_identity_private.hash_code(u::text||':'||room_code),240,t) then return '{"error":"Connection busy. Try again."}';end if;
 end if;
 delete from student_identity_private.limits where bucket like 'room:%' and until_at<t-interval '5 minutes';
 -- Locate without revealing ownership from arbitrary room codes, then lock current class before room before PIN/link.
 select * into g from public.desk_games where code=room_code and not guest_room and not archived;
 if not found then return denied;end if;
 select * into l from student_identity_private.links x where x.owner=g.owner and x.class_id=(g.roster->>'id')::uuid and x.user_id=u
  and x.state='active' and not x.blocked and (selected is null or x.id=selected);
 if not found then return denied;end if;
 select data into cls from public.desk_docs where owner=l.owner and id=l.class_id and kind='class' for share;
 if not found or coalesce((cls->>'archived')::boolean,false) then return denied;end if;
 if op in ('join','answer','equip','signal','power') then
   select * into g from public.desk_games where code=room_code and owner=l.owner and roster->>'id'=l.class_id::text and not guest_room and not archived for update;
 else
   select * into g from public.desk_games where code=room_code and owner=l.owner and roster->>'id'=l.class_id::text and not guest_room and not archived;
 end if;
 if not found or not exists(select 1 from jsonb_array_elements(g.roster->'students') m where m->>'id'=l.student) then return denied;end if;
 select m into member from jsonb_array_elements(cls->'students') m where m->>'id'=l.student;
 if not found then return denied;end if;
 if op in ('join','equip') then
  select * into cred from public.desk_pins where owner=l.owner and class_id=l.class_id and student=l.student for update;
 else
  select * into cred from public.desk_pins where owner=l.owner and class_id=l.class_id and student=l.student for share;
 end if;
 if not found then return denied;end if;
 pin_version:=student_identity_private.hash_code('pin-version:'||cred.hash);
 select * into l from student_identity_private.links x where x.owner=g.owner and x.class_id=(g.roster->>'id')::uuid and x.user_id=u
  and x.student=cred.student and x.state='active' and not x.blocked and (selected is null or x.id=selected) for share;
 if not found then return denied;end if;
 if (op='join' or op='preview') and g.phase='finished' then return denied;end if;
 if op='preview' then
  if g.phase<>'lobby' and not exists(select 1 from jsonb_array_elements(g.players) p where p->>'student'=l.student and p?'token') then return denied;end if;
  return jsonb_build_object('eligible',true,'linkId',l.id,'className',cls->>'name','studentName',member->>'name','roomCode',room_code);
 elsif op='join' then
  if coalesce(length(trim(args->>'name')),0) not between 1 and 20 or jsonb_typeof(args->'look') is distinct from 'object' or pg_column_size(args->'look')>500
    or (args?'restore' and jsonb_typeof(args->'restore') is distinct from 'boolean') then return denied;end if;
  if cred.retry>t then return denied;end if;
  if g.phase<>'lobby' and not exists(select 1 from jsonb_array_elements(g.players) p where p->>'student'=l.student and p?'token') then return denied;end if;
  proof:=gen_random_uuid();
  insert into student_identity_private.room_join_proofs(proof_hash,room_code,owner,class_id,student,user_id,link_id,pin_version,verified_at,expires_at)
   values(student_identity_private.hash_code('room-proof:'||proof::text),room_code,l.owner,l.class_id,l.student,u,l.id,pin_version,l.verified_at,t+interval '15 seconds');
  begin
   result:=classroom_private.run('join',jsonb_build_object('code',room_code,'student',l.student,'name',trim(args->>'name'),'look',args->'look','restore',coalesce(args->'restore','false'::jsonb),'linkedProof',proof));
  exception when others then
   delete from student_identity_private.room_join_proofs where proof_hash=student_identity_private.hash_code('room-proof:'||proof::text);
   if sqlerrm in ('Choose another nickname','Unlock this hero in the lobby','Choose a valid hero and look') then return jsonb_build_object('error',sqlerrm);end if;
   return denied;
  end;
  delete from student_identity_private.room_join_proofs where proof_hash=student_identity_private.hash_code('room-proof:'||proof::text);
  if jsonb_typeof(result) is distinct from 'string' then return denied;end if;
  token:=result#>>'{}';
  select p into seat from public.desk_games d cross join lateral jsonb_array_elements(d.players) p
   where d.code=room_code and p->>'student'=l.student and p->>'token'=token;
  if not found then return denied;end if;
  insert into student_identity_private.room_access(room_code,link_id,user_id,student,seat_id,pin_version,verified_at,joined_at)
   values(room_code,l.id,u,l.student,(seat->>'id')::uuid,pin_version,l.verified_at,t)
   on conflict on constraint room_access_pkey do update set user_id=excluded.user_id,student=excluded.student,seat_id=excluded.seat_id,
    pin_version=excluded.pin_version,verified_at=excluded.verified_at,joined_at=excluded.joined_at;
  return jsonb_build_object('ok',true,'linkId',l.id,'seatId',seat->>'id');
 end if;
 -- No browser-supplied bearer token or host controls. Every sensitive call verifies current binding, roster and PIN version.
 select * into binding from student_identity_private.room_access x where x.room_code=request_scope.room_code
  and x.link_id=l.id and x.user_id=u and x.student=l.student and x.pin_version=request_scope.pin_version and x.verified_at=l.verified_at;
 if not found then return denied;end if;
 select p into seat from jsonb_array_elements(g.players) p where p->>'student'=l.student and p->>'id'=binding.seat_id::text and p?'token';
 if not found then return denied;end if;
 if g.phase='finished' and op<>'state' then return denied;end if;
 token:=seat->>'token';
 engine_args:=jsonb_build_object('code',room_code,'token',token);
 if op='answer' then engine_args:=engine_args||jsonb_build_object('idx',args->'idx','answer',args->'answer');
 elsif op='power' then engine_args:=engine_args||jsonb_build_object('idx',args->'idx','power',args->'power');
 elsif op='signal' then engine_args:=engine_args||jsonb_build_object('count',args->'count');
 elsif op='equip' then engine_args:=engine_args||jsonb_build_object('look',args->'look');end if;
 begin
  result:=classroom_private.run(op,engine_args);
 exception when others then
  if op='state' or sqlerrm in ('Room not found','Rejoin using your PIN') then return denied;end if;
  return '{"error":"This classroom action is unavailable right now."}';
 end;
 return result;
end$$;
revoke all on function student_identity_private.linked_room_request(text,jsonb) from public,anon,authenticated;
grant execute on function student_identity_private.linked_room_request(text,jsonb) to authenticated;
create function public.quest_linked_room(op text,args jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $$select student_identity_private.linked_room_request(op,args)$$;
revoke all on function public.quest_linked_room(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_linked_room(text,jsonb) to authenticated;
commit;
