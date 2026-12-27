-- Safe, additive unified host setup. Existing six-digit games and class rooms remain unchanged.
begin;
set local lock_timeout='5s';
alter table public.desk_games add column guest_room boolean not null default false;
comment on column public.desk_games.guest_room is 'Guest sessions have no class/PIN enrollment or persistent student rewards.';
-- Patch only exact guarded points of the existing room engine. Do not replace its
-- scoring, timer, host controls, auto-next, or seat-token checks.
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 needle text; replacement text;
begin
 for needle,replacement in select * from (values
 ($old$ if op='host' then$old$,$new$
 if op='host_unified' then
   if uid is null then raise exception 'Sign in first'; end if;
   if coalesce(args->>'mode','') not in ('classic','racing','boss','tug') then raise exception 'Choose a play style'; end if;
   if coalesce(args->>'teams','') not in ('0','2','3','4') then raise exception 'Choose a grouping'; end if;
   team_count:=(args->>'teams')::int;
   if (args->>'mode'='boss' and team_count<>0) or (args->>'mode'='tug' and team_count<>2) then
      raise exception 'This mode requires its own grouping';
   end if;
   if args->>'classId' is null then
     cls:=jsonb_build_object('id',gen_random_uuid(),'name','Guest room (no class)','students','[]'::jsonb);
   else
     select data into cls from public.desk_docs where owner=uid and id=(args->>'classId')::uuid
        and kind='class' and coalesce(data->>'archived','false')<>'true';
     if cls is null then raise exception 'Class unavailable'; end if;
     if coalesce(jsonb_array_length(cls->'students'),0)<1 then raise exception 'Add students first'; end if;
   end if;
   -- Server reads only the current owner's canonical Classic quiz; the browser
   -- cannot inject questions, keys, class members, or override scores.
   select jsonb_build_object('id',z.id,'title',z.title,'subject','','grade','','quarter','',
     'speed',true,'bonus',false,'shuffle',false,'mix',false,
     'questions',coalesce((select jsonb_agg(jsonb_build_object('kind','Multiple choice','text',q.text,
       'seconds',q.time_limit,'points',1000,'note','',
       'options',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'text',o.text,'match','') order by o.position,o.id)
         from public.options o where o.question_id=q.id),'[]'::jsonb),
       'key',coalesce((select jsonb_agg(o.id order by o.position,o.id)
         from public.options o where o.question_id=q.id and o.is_correct),'[]'::jsonb))
       order by q.position,q.id) from public.questions q where q.quiz_id=z.id),'[]'::jsonb))
     into rowdata from public.quizzes z where z.owner=uid and z.id=(args->>'quizId')::uuid;
   if rowdata is null then raise exception 'Quiz unavailable'; end if;
   if jsonb_array_length(rowdata->'questions')<1 or exists(
      select from jsonb_array_elements(rowdata->'questions') x where jsonb_array_length(x->'options') not between 2 and 6
        or jsonb_array_length(x->'key')<>1) then raise exception 'Save a valid quiz first'; end if;
   rowdata:=rowdata||jsonb_build_object('racing',args->>'mode'='racing','teamCount',team_count,
     'arena',case when args->>'mode' in ('boss','tug') then args->>'mode' end);
   loop
     insert into public.desk_games(code,owner,quiz,roster,guest_room)
     values((1000000+floor(random()*9000000))::int::text,uid,rowdata,cls,args->>'classId' is null)
     on conflict do nothing returning * into g;
     exit when found;
   end loop;
   return to_jsonb(g.code);
 end if;
 if op='host' then$new$),
 ($old$ if op='state' then
   select * into g from public.desk_games where code=args->>'code';$old$,$new$
 if op='room_kind' then
   -- A room code discloses only the admission method, never learner details.
   select * into g from public.desk_games where code=args->>'code' and phase='lobby' and not archived;
   if not found then raise exception 'Room unavailable'; end if;
   return to_jsonb(case when g.guest_room then 'guest' else 'class' end);
 end if;
 if op='state' then
   select * into g from public.desk_games where code=args->>'code';$new$),
 ($old$ if op='join' then
   if g.phase='finished' then raise exception 'Session ended'; end if;$old$,$new$
 if op='join' and g.guest_room then
   if g.phase<>'lobby' or g.archived then raise exception 'Room is closed'; end if;
   if cost<>0 then raise exception 'Choose a free hero for a guest room'; end if;
   if jsonb_array_length(g.players)>=100 then raise exception 'Guest room is full'; end if;
   if coalesce(length(nick),0) not between 1 and 20 or exists(select from jsonb_array_elements(g.players) p where lower(p->>'name')=lower(nick)) then raise exception 'Choose another nickname'; end if;
   -- Never trust provided student IDs in a guest room. The seat owns a
   -- cryptographic token and ephemeral identity independent of any roster.
   tok:=gen_random_uuid()::text;
   me:=jsonb_build_object('id',gen_random_uuid(),'student',gen_random_uuid(),'token',tok,'name',nick,
     'look',args->'look','score',0,'streak',0,'answers','{}'::jsonb);
   if team_count>0 then me:=me||jsonb_build_object('team',jsonb_array_length(g.players)%team_count); end if;
   update public.desk_games set players=players||jsonb_build_array(me) where code=g.code;
   return to_jsonb(tok);
 end if;
 if op='join' then
   if g.phase='finished' then raise exception 'Session ended'; end if;$new$),
 ($old$ if op='equip' then
   if me is null or g.phase<>'lobby' then raise exception 'Change heroes in the lobby'; end if;$old$,$new$
 if op='equip' and g.guest_room then
   if me is null or g.phase<>'lobby' or cost<>0 then raise exception 'Choose a free hero in the lobby'; end if;
   update public.desk_games set players=jsonb_set(players,array[pos::text,'look'],args->'look') where code=g.code;
   return 'true';
 end if;
 if op='equip' then
   if me is null or g.phase<>'lobby' then raise exception 'Change heroes in the lobby'; end if;$new$),
 ($old$where d.owner=g.owner and d.class_id=(g.roster->>'id')::uuid and d.student=e.student_id;$old$,$new$where not g.guest_room and d.owner=g.owner and d.class_id=(g.roster->>'id')::uuid and d.student=e.student_id;$new$),
 ($old$ where d.owner=g.owner and d.class_id=(g.roster->>'id')::uuid and d.student=p->>'student'$old$,$new$ where not g.guest_room and d.owner=g.owner and d.class_id=(g.roster->>'id')::uuid and d.student=p->>'student'$new$),
 ($old$where owner=g.owner and class_id=(g.roster->>'id')::uuid and student=me->>'student';$old$,$new$where not g.guest_room and owner=g.owner and class_id=(g.roster->>'id')::uuid and student=me->>'student';$new$),
 ($old$'teamCount',team_count,'profile',profile$old$,$new$'guest',g.guest_room,'teamCount',team_count,'profile',profile$new$)
 ) as edits(old_text,new_text)
 loop
   if array_length(string_to_array(src,needle),1) is distinct from 2 then raise exception 'Unexpected classroom definition at %',needle; end if;
   src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
-- Defense in depth: guest rooms are never a route to student profiles or
-- persistent class reward/history through the student progress endpoint.
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.student_progress(jsonb)'::regprocedure);
 needle text; replacement text;
begin
 for needle,replacement in select * from (values
 ($old$where g.code=args->>'code' and d.student=sid$old$,$new$where not g.guest_room and g.code=args->>'code' and d.student=sid$new$),
 ($old$where g.owner=cred.owner and g.roster->>'id'=cred.class_id::text$old$,$new$where not g.guest_room and g.owner=cred.owner and g.roster->>'id'=cred.class_id::text$new$)
 ) as edits(old_text,new_text)
 loop
   if array_length(string_to_array(src,needle),1)<2 then raise exception 'Unexpected student progress definition'; end if;
   src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
commit;
