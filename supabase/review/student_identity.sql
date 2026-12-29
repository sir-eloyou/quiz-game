-- REVIEW ONLY: additive student identity. No production apply without explicit approval.
begin;
create schema student_identity_private;
revoke all on schema student_identity_private from public,anon,authenticated;
grant usage on schema student_identity_private to authenticated;
create table student_identity_private.class_codes(
 owner uuid not null,class_id uuid not null,code_hash text not null unique check(length(code_hash)=64),
 expires_at timestamptz not null,created_at timestamptz not null default clock_timestamp(),
 primary key(owner,class_id),foreign key(owner,class_id) references public.desk_docs(owner,id) on delete cascade
);
create table student_identity_private.links(
 id uuid not null unique default gen_random_uuid(),owner uuid not null,class_id uuid not null,student text not null,
 user_id uuid references auth.users(id) on delete set null,
 state text not null check(state in ('active','revoked')),blocked boolean not null default false,
 verified_at timestamptz not null,revoked_at timestamptz,
 primary key(owner,class_id,student),
 foreign key(owner,class_id,student) references public.desk_pins(owner,class_id,student) on delete cascade,
 check((state='active' and not blocked and revoked_at is null) or (state='revoked' and revoked_at is not null))
);
create unique index student_identity_one_account_per_class on student_identity_private.links(owner,class_id,user_id)
 where state='active' and user_id is not null;
create index student_identity_user_links on student_identity_private.links(user_id) where state='active';
create table student_identity_private.limits(bucket text primary key,until_at timestamptz not null,hits integer not null check(hits>=0));
create index student_identity_limit_expiry on student_identity_private.limits(until_at);
alter table student_identity_private.class_codes enable row level security;
alter table student_identity_private.links enable row level security;
alter table student_identity_private.limits enable row level security;
revoke all on all tables in schema student_identity_private from public,anon,authenticated;

create function student_identity_private.hash_code(v text) returns text
language sql immutable strict set search_path=pg_catalog,pg_temp as $$select encode(sha256(convert_to(v,'UTF8')),'hex')$$;
create function student_identity_private.take_limit(k text,n int,t timestamptz) returns boolean
language plpgsql set search_path=pg_catalog,pg_temp as $$
declare total int;begin
 insert into student_identity_private.limits as l values(k,t+interval '1 minute',1)
 on conflict(bucket) do update set hits=case when l.until_at<=t then 1 else least(l.hits+1,100000) end,
 until_at=case when l.until_at<=t then t+interval '1 minute' else l.until_at end returning hits into total;
 return total<=n;
end$$;
-- Fail closed on missing/revoked Supabase session, deleted/unconfirmed user, or anonymous auth.
create function student_identity_private.current_user_id() returns uuid
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare u uuid:=auth.uid();session_key text:=auth.jwt()->>'session_id';
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
 or coalesce(session_key,'')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null;end if;
 if not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id
  where s.id=session_key::uuid and s.user_id=u and (s.not_after is null or s.not_after>statement_timestamp())
   and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=statement_timestamp()) and a.deleted_at is null) then return null;end if;
 return u;
end$$;

-- Any existing teacher PIN reset retires a linked account automatically; teacher can issue a fresh PIN to recover.
-- No old credential, token or raw account email is copied. Existing grade/reward rows never move.
create function student_identity_private.reset_link_on_pin_change() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if old.hash is distinct from new.hash then
  update student_identity_private.links set state='revoked',blocked=false,revoked_at=clock_timestamp()
   where owner=new.owner and class_id=new.class_id and student=new.student;
 end if;
 return new;
end$$;
create trigger cq_student_identity_pin_reset after update of hash on public.desk_pins
 for each row when (old.hash is distinct from new.hash) execute function student_identity_private.reset_link_on_pin_change();
-- Roster edits may remove without deleting the PIN row. Treat archive/removal as revocation; re-add does not restore account access.
create function student_identity_private.revoke_removed_roster() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if old.kind='class' then
  update student_identity_private.links l set state='revoked',blocked=true,revoked_at=clock_timestamp()
  where l.owner=old.owner and l.class_id=old.id and (l.state='active' or not l.blocked)
   and (new.kind<>'class' or coalesce((new.data->>'archived')::boolean,false)
     or not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(new.data->'students')='array' then new.data->'students' else '[]'::jsonb end) m where m->>'id'=l.student));
  if new.kind<>'class' or coalesce((new.data->>'archived')::boolean,false) then
    update student_identity_private.class_codes set expires_at=clock_timestamp() where owner=old.owner and class_id=old.id;
  end if;
 end if;
 return new;
end$$;
create trigger cq_student_identity_roster_update after update of data,kind on public.desk_docs
 for each row when (old.kind='class') execute function student_identity_private.revoke_removed_roster();

-- A single API contract, all authorization determined from verified session and current roster.
create function student_identity_private.request(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 u uuid:=student_identity_private.current_user_id();t timestamptz:=clock_timestamp();
 denied constant jsonb:='{"error":"Check your class code, student ID and PIN or ask your teacher for help."}';
 unavailable constant jsonb:='{"error":"Class access is unavailable."}';
 found_code student_identity_private.class_codes;link_record student_identity_private.links;cred public.desk_pins;
 cls jsonb; sid text; pin text; code text; clazz uuid; lid uuid; secret uuid; result jsonb; member jsonb;
begin
 if u is null then return '{"error":"Sign in with a verified account first."}';end if;
 if op is null or op not in ('mine','link','progress','teacher_classes','teacher_roster','teacher_code','teacher_unlink')
    or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>2048 then return '{"error":"Invalid request."}';end if;
 -- Authenticated limits; no raw IP or PIN storage. Separate claim cap prevents repeated bcrypt guesses.
 if op='link' then
  if not student_identity_private.take_limit('claim:global',300,t) then return denied;end if;
  if not student_identity_private.take_limit('claim:'||student_identity_private.hash_code(u::text),8,t) then return denied;end if;
 else
  if not student_identity_private.take_limit('read:'||student_identity_private.hash_code(u::text),90,t) then return unavailable;end if;
 end if;
 delete from student_identity_private.limits where until_at<t-interval '5 minutes';
 if op='mine' then
  if args<>'{}'::jsonb then return unavailable;end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'className',d.data->>'name','studentName',m->>'name',
    'verifiedAt',l.verified_at) order by d.data->>'name',l.id),'[]') into result
   from student_identity_private.links l join public.desk_docs d on d.owner=l.owner and d.id=l.class_id
   join public.desk_pins p on p.owner=l.owner and p.class_id=l.class_id and p.student=l.student
   cross join lateral jsonb_array_elements(d.data->'students') m
   where l.user_id=u and l.state='active' and not l.blocked and d.kind='class'
    and not coalesce((d.data->>'archived')::boolean,false) and m->>'id'=l.student;
  return jsonb_build_object('classes',result);
 elsif op='teacher_classes' then
  if args<>'{}'::jsonb then return unavailable;end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.data->>'name',
   'studentCount',jsonb_array_length(d.data->'students'),'codeExpiresAt',c.expires_at) order by d.data->>'name',d.id),'[]') into result
   from public.desk_docs d left join student_identity_private.class_codes c on c.owner=d.owner and c.class_id=d.id
   where d.owner=u and d.kind='class' and not coalesce((d.data->>'archived')::boolean,false);
  return jsonb_build_object('classes',result);
 end if;
 if op='link' then
  if (args-'code'-'student'-'pin')<>'{}'::jsonb then return denied;end if;
  code:=lower(trim(coalesce(args->>'code','')));sid:=trim(coalesce(args->>'student',''));pin:=coalesce(args->>'pin','');
  if code!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or length(sid) not between 1 and 80 or pin!~'^[0-9]{6,12}$' then return denied;end if;
  -- Lookup code without lock, then lock class first: same lock order as teacher roster/PIN actions.
  select * into found_code from student_identity_private.class_codes where code_hash=student_identity_private.hash_code(code) and expires_at>t;
  if not found then perform extensions.crypt(pin,extensions.gen_salt('bf',10));return denied;end if;
  select data into cls from publifound_code.desk_docs where owner=found_code.owner and id=found_code.class_id and kind='class' for update;
  if not found or coalesce((cls->>'archived')::boolean,false) or found_code.owner=u then
   perform extensions.crypt(pin,extensions.gen_salt('bf',10));return denied;end if;
  perform 1 from student_identity_private.class_codes where owner=found_code.owner and class_id=found_code.class_id and code_hash=found_code.code_hash and expires_at>clock_timestamp() for share;
  if not found then perform extensions.crypt(pin,extensions.gen_salt('bf',10));return denied;end if;
  select m into member from jsonb_array_elements(cls->'students') m where m->>'id'=sid;
  if not found then perform extensions.crypt(pin,extensions.gen_salt('bf',10));return denied;end if;
  select * into cred from publifound_code.desk_pins where owner=found_code.owner and class_id=found_code.class_id and student=sid for update;
  if not found or cred.retry>t then perform extensions.crypt(pin,extensions.gen_salt('bf',10));return denied;end if;
  if extensions.crypt(pin,cred.hash) is distinct from cred.hash then
   update publifound_code.desk_pins set failures=(coalesce(failures,0)+1)%5,
    retry=case when coalesce(failures,0)>=4 then t+interval '5 minutes' end
    where owner=found_code.owner and class_id=found_code.class_id and student=sid;
   return denied;
  end if;
  select * into link_record from student_identity_private.links where owner=found_code.owner and class_id=found_code.class_id and student=sid for update;
  if found then
   if link_record.state='active' then
    if link_record.user_id is distinct from u then return denied;end if;
    return jsonb_build_object('ok',true,'id',link_record.id);
   elsif link_record.blocked then return denied;end if;
  end if;
  if exists(select 1 from student_identity_private.links where owner=found_code.owner and class_id=found_code.class_id and user_id=u and state='active') then return denied;end if;
  if (select count(*) from student_identity_private.links where user_id=u and state='active')>=200 then return denied;end if;
  update publifound_code.desk_pins set failures=0,retry=null where owner=found_code.owner and class_id=found_code.class_id and student=sid;
  insert into student_identity_private.links as existing(owner,class_id,student,user_id,state,blocked,verified_at,revoked_at)
    values(found_code.owner,found_code.class_id,sid,u,'active',false,t,null)
    on conflict(owner,class_id,student) do update set user_id=excluded.user_id,state='active',blocked=false,verified_at=t,revoked_at=null
     where existing.state='revoked' and not existing.blocked returning * into link_record;
  if not found then return denied;end if;
  return jsonb_build_object('ok',true,'id',link_record.id);
 elsif op='progress' then
  if (args-'id')<>'{}'::jsonb or coalesce(args->>'id','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return unavailable;end if;
  lid:=(args->>'id')::uuid;
  -- Lock current roster before link row so revocation/reset cannot race a read with stale authority.
  select * into link_record from student_identity_private.links where id=lid and user_id=u and state='active' and not blocked;
  if not found then return unavailable;end if;
  select data into cls from publifound_code.desk_docs where owner=link_record.owner and id=link_record.class_id and kind='class' for share;
  if not found or coalesce((cls->>'archived')::boolean,false) then return unavailable;end if;
  perform 1 from publifound_code.desk_pins where owner=link_record.owner and class_id=link_record.class_id and student=link_record.student for share;
  if not found then return unavailable;end if;
  select * into link_record from student_identity_private.links where id=lid and user_id=u and state='active' and not blocked for share;
  if not found then return unavailable;end if;
  select m into member from jsonb_array_elements(cls->'students') m where m->>'id'=link_record.student;
  if not found then return unavailable;end if;
  -- Read-only derived own grade history; never classmate names, identifiers, answer content, seat token, PIN, or reward mutations.
  select coalesce(jsonb_agg(h.item order by h.ended desc,h.code),'[]') into result from (
   select coalesce(g.completed_at,g.created) ended,g.code,jsonb_build_object('date',coalesce(g.completed_at,g.created),
    'title',g.quiz->>'title','subject',coalesce(g.quiz->>'subject',''),'score',(p->>'score')::int,
    'rank',1+(select count(*) from jsonb_array_elements(g.players) r where (r->>'score')::int>(p->>'score')::int),
    'total',(select count(*) from jsonb_array_elements(g.quiz->'questions') q where q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true'),
    'correct',(select count(*) from jsonb_each(p->'answers') a where a.value->>'correct'='true')) item
   from publifound_code.desk_games g cross join lateral jsonb_array_elements(g.players) p
   where g.owner=link_record.owner and g.roster->>'id'=link_record.class_id::text and g.phase='finished' and not g.archived
     and not g.guest_room and p->>'student'=link_record.student order by ended desc,g.code limit 100
  ) h;
  return jsonb_build_object('className',cls->>'name','studentName',member->>'name','history',result);
 end if;
 if coalesce(args->>'classId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return unavailable;end if;
 clazz:=(args->>'classId')::uuid;
 select data into cls from public.desk_docs where owner=u and id=clazz and kind='class' for update;
 if not found or coalesce((cls->>'archived')::boolean,false) then return unavailable;end if;
 if op='teacher_code' then
  if (args-'classId')<>'{}'::jsonb then return unavailable;end if;
  secret:=gen_random_uuid();
  insert into student_identity_private.class_codes(owner,class_id,code_hash,expires_at,created_at)
   values(u,clazz,student_identity_private.hash_code(secret::text),t+interval '7 days',t)
  on conflict(owner,class_id) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,created_at=excluded.created_at;
  return jsonb_build_object('code',secret,'expiresAt',t+interval '7 days');
 elsif op='teacher_roster' then
  if (args-'classId')<>'{}'::jsonb then return unavailable;end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',m->>'id','name',m->>'name',
   'status',case when l.state='active' and l.user_id is not null then 'verified'
    when l.blocked or (l.state='active' and l.user_id is null) then 'reset_required' else 'not_linked' end,
   'verifiedAt',case when l.state='active' and l.user_id is not null then l.verified_at end,
   'hasPIN',p.student is not null) order by m->>'name',m->>'id'),'[]') into result
   from jsonb_array_elements(cls->'students') m
   left join public.desk_pins p on p.owner=u and p.class_id=clazz and p.student=m->>'id'
   left join student_identity_private.links l on l.owner=u and l.class_id=clazz and l.student=m->>'id';
  return jsonb_build_object('students',result,'codeExpiresAt',(select expires_at from student_identity_private.class_codes where owner=u and class_id=clazz));
 elsif op='teacher_unlink' then
  if (args-'classId'-'student')<>'{}'::jsonb then return unavailable;end if;
  sid:=trim(coalesce(args->>'student',''));
  if not exists(select 1 from jsonb_array_elements(cls->'students') m where m->>'id'=sid) then return unavailable;end if;
  perform 1 from public.desk_pins where owner=u and class_id=clazz and student=sid for update;
  if not found then return unavailable;end if;
  update student_identity_private.links set state='revoked',blocked=true,revoked_at=t
   where owner=u and class_id=clazz and student=sid;
  return '{"ok":true}';
 end if;
 return unavailable;
end$$;
revoke all on all functions in schema student_identity_private from public,anon,authenticated;
grant execute on function student_identity_private.request(text,jsonb) to authenticated;
create function public.quest_student_identity(op text,args jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $$select student_identity_private.request(op,args)$$;
revoke all on function public.quest_student_identity(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_student_identity(text,jsonb) to authenticated;
commit;
