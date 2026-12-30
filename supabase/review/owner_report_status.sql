-- REVIEW ONLY: additive read-only visibility of the owner-admin's own public
-- quiz reports. Does not grant new moderation, publishing, or direct table access.
begin;
set local lock_timeout='3s';
create function public.quest_owner_report_status() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare me uuid:=auth.uid();
begin
 if me is null or not exists(
   select from quest_private.owner_admin a
   join quest_private.reviewers r on r.member=a.member
   where a.member=me
 ) then raise exception 'Owner admin required'; end if;
 return jsonb_build_object(
   'independentReviewers',(select count(*) from quest_private.reviewers where member<>me),
   'reports',coalesce((
     select jsonb_agg(jsonb_build_object(
       'code',q.code,'title',q.title,'questionCount',q.question_count,
       'reportCount',q.report_count
     ) order by q.created desc,q.code)
     from (
       select v.code,v.title,jsonb_array_length(v.questions) question_count,
         v.created,count(*) report_count
       from quest_private.editions v
       join quest_private.reports r on r.edition=v.code
       where v.owner=me and v.access='public'
       group by v.code,v.title,v.questions,v.created
     ) q
   ),'[]'::jsonb)
 );
end$$;
revoke all on function public.quest_owner_report_status() from public,anon,authenticated;
grant execute on function public.quest_owner_report_status() to authenticated;
commit;
