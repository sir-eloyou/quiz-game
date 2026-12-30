-- REVIEW ONLY: additive read-only role, class and ownership projections.
begin;
set local lock_timeout='4s';
create function public.quest_moderation_role() returns text
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare me uuid:=auth.uid();
begin
 if me is null or student_identity_private.current_user_id() is distinct from me then return null; end if;
 if exists(select from quest_private.owner_admin a join quest_private.reviewers r on r.member=a.member where a.member=me) then return 'master'; end if;
 if exists(select from quest_private.reviewers r where r.member=me) then return 'reviewer'; end if;
 return null;
end$$;
-- Invitations and verified roster links remain different grants, coalesced by the exact teacher/class pair.
create function public.quest_my_class_access() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare me uuid:=auth.uid(); verified_user uuid;
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise exception 'Sign in first'; end if;
 verified_user:=student_identity_private.current_user_id();
 return coalesce((
  with joined as (select m.owner,m.class_id from quest_private.members m where m.member=me),
  linked as (
   select l.owner,l.class_id,l.id link_id,l.verified_at,roster_member.value->>'name' student_name
    from student_identity_private.links l join public.desk_docs d on d.owner=l.owner and d.id=l.class_id
    join public.desk_pins p on p.owner=l.owner and p.class_id=l.class_id and p.student=l.student
    cross join lateral jsonb_array_elements(case when jsonb_typeof(d.data->'students')='array' then d.data->'students' else '[]'::jsonb end) as roster_member(value)
    where l.user_id=verified_user and l.state='active' and not l.blocked and d.kind='class'
      and not coalesce((d.data->>'archived')::boolean,false) and roster_member.value->>'id'=l.student
  ), keys as (select owner,class_id from joined union select owner,class_id from linked)
  select jsonb_agg(jsonb_build_object('key',md5(k.owner::text||':'||k.class_id::text),
   'classId',k.class_id,'name',d.data->>'name','joined',j.class_id is not null,
   'linkId',l.link_id,'studentName',l.student_name,'verifiedAt',l.verified_at)
   order by d.data->>'name',k.class_id,k.owner)
  from keys k join public.desk_docs d on d.owner=k.owner and d.id=k.class_id
  left join joined j on j.owner=k.owner and j.class_id=k.class_id
  left join linked l on l.owner=k.owner and l.class_id=k.class_id
  where d.kind='class' and not coalesce((d.data->>'archived')::boolean,false)
 ),'[]'::jsonb);
end$$;
-- Own edition UUID is internal to the existing authorized unpublish/withdraw RPC; never displayed as a share code.
create function public.quest_my_public_editions() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise exception 'Sign in first'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('code',v.code,'quizId',v.quiz_id,'title',v.title,
    'access',v.access,'questionCount',jsonb_array_length(v.questions),'created',v.created) order by v.created desc,v.code)
  from quest_private.editions v join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
  where v.owner=me and v.access in ('pending','public') and d.kind='quiz'
    and not coalesce((d.data->>'archived')::boolean,false)),'[]'::jsonb);
end$$;
revoke all on function public.quest_moderation_role(),public.quest_my_class_access(),public.quest_my_public_editions() from public,anon,authenticated;
grant execute on function public.quest_moderation_role(),public.quest_my_class_access(),public.quest_my_public_editions() to authenticated;
commit;
