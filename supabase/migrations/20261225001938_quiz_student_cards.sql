begin;
create function classroom_private.roster_cards(args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 teacher uuid:=auth.uid();
 cid uuid:=(args->>'id')::uuid;
 cls jsonb;
 student jsonb;
 pin_list jsonb:='[]';
begin
 if teacher is null then raise exception 'Sign in first'; end if;
 if args->>'action'='list' then
   return (select coalesce(jsonb_agg(jsonb_build_object('id',student_id,'look',equipped,'xp',xp,
     'locked',coalesce(retry>clock_timestamp(),false))),'[]')
     from (select d.student as student_id,d.equipped,d.xp,d.retry from public.desk_pins d
       where d.owner=teacher and d.class_id=cid) cards);
 end if;
 select data into cls from public.desk_docs where owner=teacher and id=cid and kind='class' for update;
 if args->>'action'='reset' then
   if cls is null or not exists(select from jsonb_array_elements(cls->'students') s where s->>'id'=args->>'studentId') then
     raise exception 'Student not found';
   end if;
   pin_list:=jsonb_build_array(jsonb_build_object('id',args->>'studentId','pin',args->>'pin'));
 elsif args->>'action'='add' then
   if coalesce(trim(args->>'name'),'')='' then raise exception 'Class name required'; end if;
   if cls is null then
     if args->>'create' is distinct from 'true' then raise exception 'Class not found'; end if;
     cls:=jsonb_build_object('id',cid,'students','[]'::jsonb);
     insert into public.desk_docs(owner,id,kind,data) values(teacher,cid,'class',cls);
   end if;
   cls:=cls||jsonb_build_object('name',trim(args->>'name'));
   for student in select value from jsonb_array_elements(args->'entries') loop
     if coalesce(trim(student->>'id'),'')='' or coalesce(trim(student->>'name'),'')='' then raise exception 'Missing ID or name';end if;
     if exists(select from jsonb_array_elements(cls->'students') s where s->>'id'=student->>'id') then
       raise exception 'Student ID already exists. Refresh the class and preview again.';
     end if;
     cls:=jsonb_set(cls,'{students}',(cls->'students')||jsonb_build_object('id',student->>'id','name',student->>'name'));
     pin_list:=pin_list||jsonb_build_object('id',student->>'id','pin',student->>'pin');
   end loop;
 else raise exception 'Invalid class action'; end if;
 return classroom_private.run('roster',cls||jsonb_build_object('pins',pin_list));
end $$;
revoke all on function classroom_private.roster_cards(jsonb) from public,anon;
grant execute on function classroom_private.roster_cards(jsonb) to authenticated;
create function public.quiz_roster_cards(args jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select classroom_private.roster_cards(args);
$$;
revoke all on function public.quiz_roster_cards(jsonb) from public,anon;
grant execute on function public.quiz_roster_cards(jsonb) to authenticated;
commit;
