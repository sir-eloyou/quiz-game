-- Existing six-digit games and their tables stay intact.
begin;
create extension if not exists pgcrypto with schema extensions;
create table public.desk_docs(
 owner uuid not null default auth.uid() references auth.users on delete cascade,
 id uuid not null, kind text not null check(kind in ('quiz','class','settings')),
 data jsonb not null, primary key(owner,id)
);
alter table public.desk_docs enable row level security;
create policy desk_owner on public.desk_docs for all to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
revoke all on public.desk_docs from anon, authenticated;
grant select,insert,update,delete on public.desk_docs to authenticated;

create table public.desk_pins(
 owner uuid not null, class_id uuid not null, student text not null, hash text not null,
 failures int default 0, retry timestamptz, primary key(owner,class_id,student),
 foreign key(owner,class_id) references public.desk_docs on delete cascade
);
alter table public.desk_pins enable row level security;
revoke all on public.desk_pins from anon,authenticated;

create table public.desk_games(
 code text primary key, owner uuid not null references auth.users on delete cascade,
 created timestamptz not null default now(), quiz jsonb not null, roster jsonb not null,
 phase text not null default 'lobby', idx int not null default -1, started timestamptz,
 players jsonb not null default '[]', archived boolean not null default false
);
create index desk_history on public.desk_games(owner,created desc);
alter table public.desk_games enable row level security;
revoke all on public.desk_games from anon,authenticated;
grant select,update(archived) on public.desk_games to authenticated;
create policy desk_history_read on public.desk_games for select to authenticated using(owner=(select auth.uid()));
create policy desk_archive on public.desk_games for update to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));

-- Grading only runs in the database. IDs stay stable when options shuffle.
create function public.desk_correct(q jsonb,a jsonb) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(case q->>'kind'
 when 'Poll' then null
 when 'Word cloud' then null
 when 'Type answer' then exists(select from jsonb_array_elements_text(q->'key') k
   where lower(trim(k))=lower(trim(a->>0)) and trim(k)<>'')
 when 'Pin image' then (a->>0)::numeric between 0 and 100 and (a->>1)::numeric between 0 and 100 and
   power((a->>0)::numeric-(q->'key'->>0)::numeric,2)+power((a->>1)::numeric-(q->'key'->>1)::numeric,2)<=64
 when 'Multiple select' then a @> (q->'key') and a <@ (q->'key') and jsonb_array_length(a)=jsonb_array_length(q->'key')
 else a=q->'key' end,false)
$$;

create schema classroom_private;
grant usage on schema classroom_private to anon,authenticated;
create function classroom_private.run(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog,pg_temp as $$
declare
 uid uuid:=auth.uid(); g public.desk_games; credential public.desk_pins; cls jsonb; rowdata jsonb;
 tok text:=args->>'token'; sid text:=trim(args->>'student'); nick text:=trim(args->>'name');
 me jsonb; pos int; q jsonb; a jsonb:=args->'answer'; spent int; duration int; graded boolean;
 good boolean; pts int:=0; streak int; safe jsonb; board jsonb; elapsed bigint; host boolean; prev jsonb;
begin
 if op is null then raise exception 'Missing action';end if;
 if op='roster' then
   if uid is null or length(trim(args->>'name'))=0 then raise exception 'Class name required'; end if;
   cls:=args-'pins';
   insert into public.desk_docs(owner,id,kind,data) values(uid,(cls->>'id')::uuid,'class',cls)
   on conflict(owner,id) do update set data=excluded.data where desk_docs.kind='class';
   for rowdata in select * from jsonb_array_elements(args->'pins') loop
     if coalesce(rowdata->>'pin','') !~ '^[0-9]{6,12}$' then raise exception 'Use 6 to 12 digits for each PIN'; end if;
     insert into public.desk_pins(owner,class_id,student,hash)
     values(uid,(cls->>'id')::uuid,rowdata->>'id',extensions.crypt(rowdata->>'pin',extensions.gen_salt('bf',10)))
     on conflict(owner,class_id,student) do update set hash=excluded.hash, failures=0,retry=null;
   end loop;
   return cls;
 end if;
 if op='host' then
   if uid is null then raise exception 'Sign in first'; end if;
   select data into strict cls from public.desk_docs where owner=uid and id=(args->>'classId')::uuid and kind='class';
   if jsonb_array_length(cls->'students')<1 then raise exception 'Add students first'; end if;
   if not exists(select from public.desk_docs where owner=uid and kind='quiz' and id=(args->'quiz'->>'id')::uuid) then raise exception 'Save quiz first'; end if;
   loop
     insert into public.desk_games(code,owner,quiz,roster)
     values((1000000+floor(random()*9000000))::int::text,uid,args->'quiz',cls)
     on conflict do nothing returning * into g;
     exit when found;
   end loop;
   return to_jsonb(g.code);
 end if;

 if op='state' then
   select * into g from public.desk_games where code=args->>'code';
 else
   select * into g from public.desk_games where code=args->>'code' for update;
 end if;
 if g.code is null then raise exception 'Room not found'; end if;
 host:=coalesce(g.owner=uid,false) and tok is null;
 if op='join' then
   if length((args->'look')::text)>180 or jsonb_typeof(args->'look') is distinct from 'object' then raise exception 'Invalid avatar'; end if;
   if g.phase='finished' then raise exception 'Session ended'; end if;
   select * into credential from public.desk_pins where owner=g.owner and class_id=(g.roster->>'id')::uuid and student=sid for update;
   if not found or credential.retry>clock_timestamp() or not exists(
     select from jsonb_array_elements(g.roster->'students') s where s->>'id'=sid)
   then return '{"error":"Check your ID and PIN or try again later"}'; end if;
   if extensions.crypt(coalesce(args->>'pin',''),credential.hash) is distinct from credential.hash then
     update public.desk_pins set failures=(failures+1)%5,retry=case when failures>=4 then now()+interval '5 minutes' end
     where owner=g.owner and class_id=credential.class_id and student=sid;
     return '{"error":"Check your ID and PIN or try again later"}';
   end if;
   update public.desk_pins set failures=0,retry=null where owner=g.owner and class_id=credential.class_id and student=sid;
   select value into me from jsonb_array_elements(g.players) where value->>'student'=sid;
   if me is not null then return me->'token'; end if;
   if g.phase<>'lobby' then raise exception 'The class has started'; end if;
   if coalesce(length(nick),0) not between 1 and 20 or exists(select from jsonb_array_elements(g.players) p where lower(p->>'name')=lower(nick)) then raise exception 'Choose another nickname'; end if;
   tok:=gen_random_uuid()::text;
   me:=jsonb_build_object('id',gen_random_uuid(),'student',sid,'token',tok,'name',nick,'look',args->'look','score',0,'streak',0,'answers','{}'::jsonb);
   update public.desk_games set players=players||jsonb_build_array(me) where code=g.code;
   return to_jsonb(tok);
 end if;
 select value,(ordinality-1)::int into me,pos from jsonb_array_elements(g.players) with ordinality where value->>'token'=tok;
 if not host and me is null then raise exception 'Rejoin using your PIN'; end if;
 if op='advance' and host then
   if args->>'phase' is distinct from g.phase or (args->>'idx')::int is distinct from g.idx or g.phase='finished' then raise exception 'Refresh the session'; end if;
   if g.phase='open' then g.phase:='reveal';
   elsif g.idx+1>=jsonb_array_length(g.quiz->'questions') then g.phase:='finished';
   else
     g.idx:=g.idx+1; g.phase:='open'; g.started:=clock_timestamp();
     select coalesce(jsonb_agg(p||jsonb_build_object('previous',p->'score','streak',
       case when p->'answers' ? (g.idx-1)::text or g.quiz->'questions'->(g.idx-1)->>'kind' in ('Poll','Word cloud') then (p->>'streak')::int else 0 end)),'[]') into g.players from jsonb_array_elements(g.players) p;
   end if;
   update public.desk_games set idx=g.idx,phase=g.phase,started=g.started,players=g.players where code=g.code;
   return 'true';
 end if;
 q:=g.quiz->'questions'->g.idx;
 duration:=(q->>'seconds')::int*1000;
 elapsed:=floor(extract(epoch from clock_timestamp()-g.started)*1000)::bigint;
 if op='answer' and me is not null then
   if (args->>'idx')::int is distinct from g.idx then raise exception 'Round changed'; end if;
   if me->'answers' ? g.idx::text then return 'true'; end if;
   if g.phase<>'open' or elapsed>=duration then raise exception 'Round closed'; end if;
   if a is null or jsonb_typeof(a)<>'array' or jsonb_array_length(a) not between 1 and 6 or length(a::text)>1500 then raise exception 'Invalid response'; end if;
   graded:=q->>'kind' not in ('Poll','Word cloud');
   good:=graded and public.desk_correct(q,a);
   streak:=(me->>'streak')::int;
   if good then
     streak:=streak+1;
     pts:=round((q->>'points')::int * case when (g.quiz->>'speed')::boolean then 1.0-0.5*elapsed/duration else 1 end);
     if (g.quiz->>'bonus')::boolean then pts:=pts+case streak when 3 then 100 when 5 then 250 else 0 end; end if;
   elsif graded then streak:=0; end if;
   me:=jsonb_set(me,array['answers',g.idx::text],jsonb_build_object('value',a,'correct',case when graded then good end,'ms',elapsed,'points',pts,'streak',streak))
    ||jsonb_build_object('score',(me->>'score')::int+pts,'streak',streak);
   update public.desk_games set players=jsonb_set(players,array[pos::text],me) where code=g.code;
   return 'true';
 end if;
 if op<>'state' then raise exception 'Invalid action'; end if;
 if g.phase<>'lobby' then
   safe:=q-'key'-'note'-'options'||jsonb_build_object('options',coalesce((select jsonb_agg(o-'match') from jsonb_array_elements(q->'options') o),'[]'));
   if g.phase<>'open' then safe:=q; end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p->'id','name',p->'name','look',p->'look',
   'score',case when g.phase='open' then p->'previous' else p->'score' end,
   'previous',p->'previous','answered',p->'answers' ? g.idx::text,
   'streak',case when g.phase<>'open' then p->'streak' end,
   'last',case when g.phase in ('reveal','finished') then case when host or p->'id'=me->'id' then p->'answers'->(g.idx::text) else (p->'answers'->(g.idx::text))-'value' end end)),'[]')
 into board from jsonb_array_elements(g.players) p;
 return jsonb_build_object('title',g.quiz->'title','total',jsonb_array_length(g.quiz->'questions'),'phase',g.phase,
 'idx',g.idx,'left',greatest(0,duration-elapsed),'q',safe,'board',board,'mine',me->'id','host',host);
end $$;
revoke all on function classroom_private.run(text,jsonb) from public;
grant execute on function classroom_private.run(text,jsonb) to anon,authenticated;
create function public.classroom(op text,args jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select classroom_private.run(op,args);
$$;
revoke all on function public.classroom(text,jsonb) from public;
grant execute on function public.classroom(text,jsonb) to authenticated,anon;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('quiz-media','quiz-media',false,1500000,array['image/jpeg','image/png','image/webp']) on conflict do nothing;
create policy quiz_media_read on storage.objects for select to authenticated
using(bucket_id='quiz-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy quiz_media_add on storage.objects for insert to authenticated
with check(bucket_id='quiz-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
