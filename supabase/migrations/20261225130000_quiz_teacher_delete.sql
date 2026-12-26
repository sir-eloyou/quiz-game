begin;
-- Preserve retired IDs so a new student cannot inherit an old report or room.
create function classroom_private.guard_retired_ids() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.kind='class' and old.data ? 'retiredIds' then
   if not coalesce(new.data->'retiredIds' @> (old.data->'retiredIds'),false)
      or exists(select from jsonb_array_elements(new.data->'students') s
        where (old.data->'retiredIds') ? (s->>'id')) then
     raise exception 'Student ID retired. Refresh the class and use a new ID.';
   end if;
 end if;
 return new;
end $$;
revoke all on function classroom_private.guard_retired_ids() from public,anon,authenticated;
create trigger quiz_guard_retired_ids before update on public.desk_docs
for each row execute function classroom_private.guard_retired_ids();

-- Only this routine needs the extra privileges for PIN removal, session
-- revocation and result deletion. No new table privileges for API users.
create function classroom_private.teacher_delete(args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 teacher uuid:=auth.uid();
 kind_arg text:=args->>'kind';
 cid uuid;
 doc jsonb;
 sid text:=args->>'student';
begin
 if teacher is null then raise exception 'Sign in first'; end if;
 if kind_arg='game' then
   delete from public.desk_games where owner=teacher and code=args->>'code'
     and created=(args->>'created')::timestamptz;
   if not found then raise exception 'Game unavailable. Refresh history.'; end if;
   return 'true'::jsonb;
 end if;
 if kind_arg is null or kind_arg not in ('student','class','quiz') then raise exception 'Invalid action'; end if;
 cid:=(args->>'id')::uuid;
 select data into doc from public.desk_docs
 where owner=teacher and id=cid and kind=case when kind_arg='quiz' then 'quiz' else 'class' end
 for update;
 if not found or doc is distinct from args->'expected' then
   raise exception 'Item changed or unavailable. Refresh before deleting.';
 end if;
 if kind_arg in ('class','student') then
   if kind_arg='student' and not exists(
     select from jsonb_array_elements(doc->'students') s where s->>'id'=sid
   ) then raise exception 'Student unavailable. Refresh the class.'; end if;
   -- Lock game rows before PINs, matching the room join lock order.
   update public.desk_games g set players=(
     select jsonb_agg(case when kind_arg='class' or p->>'student'=sid then p-'token' else p end order by n)
     from jsonb_array_elements(g.players) with ordinality x(p,n)
   ) where g.owner=teacher and g.roster->>'id'=cid::text
     and exists(select from jsonb_array_elements(g.players) p
       where p ? 'token' and (kind_arg='class' or p->>'student'=sid));
 end if;
 if kind_arg='student' then
   delete from public.desk_pins where owner=teacher and class_id=cid and student=sid;
   doc:=doc || jsonb_build_object(
     'students',coalesce((select jsonb_agg(s order by n) from jsonb_array_elements(doc->'students')
       with ordinality x(s,n) where s->>'id' is distinct from sid),'[]'::jsonb),
     'retiredIds',coalesce(doc->'retiredIds','[]'::jsonb)||jsonb_build_array(sid));
   update public.desk_docs set data=doc where owner=teacher and id=cid and kind='class';
   return doc;
 end if;
 delete from public.desk_docs where owner=teacher and id=cid and kind=kind_arg;
 if not found then raise exception 'Item unavailable.'; end if;
 return 'true'::jsonb;
end $$;
revoke all on function classroom_private.teacher_delete(jsonb) from public,anon;
grant execute on function classroom_private.teacher_delete(jsonb) to authenticated;
create function public.quiz_teacher_delete(args jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select classroom_private.teacher_delete(args);
$$;
revoke all on function public.quiz_teacher_delete(jsonb) from public,anon;
grant execute on function public.quiz_teacher_delete(jsonb) to authenticated;
commit;
