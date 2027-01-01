-- Disable creation of private quiz links. Existing links retain their original
-- expiry and remain revocable by their owner. Publishing replaces only the
-- previous public edition, not active private links or class assignments.
CREATE OR REPLACE FUNCTION public.quest_access(op text, args jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
 me uuid:=auth.uid(); doc uuid:=(args->>'id')::uuid; cid uuid:=(args->>'classId')::uuid;
 token uuid:=(args->>'code')::uuid; mode text:=args->>'access';
 inv quest_private.invites; e quest_private.editions; source jsonb;
 item jsonb; ans jsonb; sanitized jsonb:='[]'; idx int:=0; pts int:=0; total int:=0;
 reviewer boolean:=exists(select from quest_private.reviewers where member=me);
begin
 if op='library' then
  return coalesce((select jsonb_agg(jsonb_build_object('title',v.title,'code',v.code,
   'count',jsonb_array_length(v.questions),'access',v.access,'classId',v.class_id) order by v.created desc)
   from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
   where q.kind='quiz' and not coalesce((q.data->>'archived')::boolean,false) and
   (v.access='public' or (v.access='class' and exists(
     select from quest_private.members m join public.desk_docs c on c.owner=m.owner and c.id=m.class_id
     where m.member=me and m.owner=v.owner and m.class_id=v.class_id and c.kind='class'
       and not coalesce((c.data->>'archived')::boolean,false))))),'[]');
 end if;
 if me is null and op not in ('open','submit') then raise exception 'Sign in first'; end if;
 if op='joined' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.data->>'name'))
   from quest_private.members m join public.desk_docs c on c.owner=m.owner and c.id=m.class_id
   where m.member=me and c.kind='class' and not coalesce((c.data->>'archived')::boolean,false)),'[]');
 elsif op in ('invite','uninvite','members','remove') then
  perform 1 from public.desk_docs where owner=me and id=cid and kind='class'
   and not coalesce((data->>'archived')::boolean,false) for update;
  if not found then raise exception 'Class unavailable'; end if;
  if op='members' then
    return coalesce((select jsonb_agg(member) from quest_private.members where owner=me and class_id=cid),'[]');
  elsif op='remove' then
    delete from quest_private.members where owner=me and class_id=cid and member=(args->>'member')::uuid;
    return 'true';
  end if;
  delete from quest_private.invites where owner=me and class_id=cid;
  if op='uninvite' then return 'true'; end if;
  insert into quest_private.invites(owner,class_id) values(me,cid) returning * into inv;
  return to_jsonb(inv.code);
 elsif op='join' then
  select i.* into inv from quest_private.invites i join public.desk_docs c on c.owner=i.owner and c.id=i.class_id
   where i.code=token and i.expires>clock_timestamp() and i.owner<>me and c.kind='class'
   and not coalesce((c.data->>'archived')::boolean,false) for update of i;
  if not found then raise exception 'Invite invalid or expired'; end if;
  insert into quest_private.members values(inv.owner,inv.class_id,me);
  delete from quest_private.invites where code=token;
  return 'true';
 elsif op='status' then
  return coalesce((select jsonb_agg(jsonb_build_object('code',v.code,'access',v.access,
   'guests',v.guests,'expires',v.expires,'guestCount',(select count(*) from quest_private.attempts a where a.edition=v.code and guest),
   'accountCount',(select count(*) from quest_private.attempts a where a.edition=v.code and not guest)))
   from quest_private.editions v where owner=me and quiz_id=doc and access<>'revoked'),'[]');
 elsif op in ('share','revoke') then
  select data into source from public.desk_docs where owner=me and id=doc and kind='quiz'
   and not coalesce((data->>'archived')::boolean,false) for update;
  if not found then raise exception 'Quiz unavailable'; end if;
  if op='revoke' then
   update quest_private.editions set access='revoked' where owner=me and quiz_id=doc and code=token;
   if not found then raise exception 'Share unavailable'; end if;
   return 'true';
  end if;
  if mode='link' then raise exception 'New private links are disabled. Existing links remain valid until expiry.'; end if;
  if mode is null or mode not in ('pending','class') or source is distinct from args->'source'
    or nullif(trim(source->>'title'),'') is null or jsonb_typeof(args->'questions') is distinct from 'array'
    or jsonb_array_length(args->'questions') not between 1 and 100
    or jsonb_array_length(args->'questions')<>jsonb_array_length(source->'questions')
    or pg_column_size(args)>500000 then raise exception 'Invalid or changed quiz'; end if;
  if mode='class' and not exists(select from public.desk_docs where owner=me and id=cid and kind='class'
     and not coalesce((data->>'archived')::boolean,false)) then raise exception 'Choose your own active class'; end if;
  for item in select value from jsonb_array_elements(args->'questions') loop
    if item->>'kind' is null or item->>'kind' not in ('Multiple choice','True / false','Multiple select','Type answer','Puzzle','Matching','Speed Hunt','Word search','Memory Match','Mystery Word','Word Scramble')
      or jsonb_typeof(item->'key') is distinct from 'array' or jsonb_array_length(item->'key')=0
      or jsonb_typeof(item->'options') is distinct from 'array' or item ?| array['path','image']
      or exists(select from jsonb_array_elements(item->'options') o where o ?| array['path','image'])
      then raise exception 'Share text and puzzle questions only'; end if;
  end loop;
  update quest_private.editions set access='revoked' where owner=me and quiz_id=doc
   and ((mode='pending' and access='pending') or (mode='class' and access='class' and class_id=cid));
  insert into quest_private.editions(owner,quiz_id,class_id,title,questions,access,guests,expires)
    values(me,doc,case when mode='class' then cid end,source->>'title',args->'questions',mode,
    mode='pending' or (mode='link' and coalesce((args->>'guests')::boolean,false)),
    case when mode='link' then now()+interval '30 days' end) returning * into e;
  return to_jsonb(e.code);
 elsif op='queue' then
  if not reviewer then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code',v.code,'title',v.title,'access',v.access,'questions',v.questions))
   from quest_private.editions v where v.owner<>me and (v.access='pending' or (v.access='public'
   and (select n from quest_private.active_report_state(v.code))>0))),'[]');
 elsif op in ('approve','reject') then
  perform 1 from quest_private.reviewers where member=me for share;
  if not found then raise exception 'Reviewer required'; end if;
  perform 1 from public.desk_docs q join quest_private.editions v on v.owner=q.owner and v.quiz_id=q.id
    where v.code=token and v.owner<>me for update of q;
  select * into e from quest_private.editions where code=token and owner<>me and access in ('pending','public') for update;
  if not found then raise exception 'Review unavailable'; end if;
  if op='approve' and e.access='pending' then
   update quest_private.editions set access='revoked' where owner=e.owner and quiz_id=e.quiz_id and code<>token and access='public';
   update quest_private.editions set access='public' where code=token;
  elsif op='reject' then
   if e.access='public' then perform quest_private.append_report_resolution(e,me,'independent-unpublished',null); end if;
   update quest_private.editions set access='revoked' where code=token;
  else perform quest_private.append_report_resolution(e,me,'independent-dismissed',null); end if;
  return 'true';
 end if;
 -- Serialize report inserts with resolution of that exact edition. Do not upgrade a shared lock.
 if op='report' then
   return quest_private.submit_report(token,args);
 end if;
 select v.* into e from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
 where v.code=token and q.kind='quiz' and not coalesce((q.data->>'archived')::boolean,false)
 and (v.expires is null or v.expires>clock_timestamp()) and (v.access='public'
  or (v.access='link' and (v.guests or me is not null))
  or (v.access='class' and exists(select from quest_private.members m join public.desk_docs c on c.owner=m.owner and c.id=m.class_id
    where m.member=me and m.owner=v.owner and m.class_id=v.class_id and c.kind='class'
      and not coalesce((c.data->>'archived')::boolean,false)))) for share of v;
 if not found then raise exception 'Access denied or expired'; end if;
 
 -- Public editions are match-only: legacy open calls get discovery metadata, never prompts or scoring.
 if e.access='public' and op='open' then
   return jsonb_build_object('title',e.title,'access','public','count',jsonb_array_length(e.questions),'questions','[]'::jsonb,'guest',me is null);
 elsif e.access='public' and op='submit' then
   raise exception 'Public quizzes are available through Find Match only';
 end if;
 if op='submit' and (jsonb_typeof(args->'answers') is distinct from 'array' or
   jsonb_array_length(args->'answers')<>jsonb_array_length(e.questions) or pg_column_size(args)>100000)
 then raise exception 'Incomplete attempt'; end if;
 for item in select value from jsonb_array_elements(e.questions) loop
  if op='open' then
   sanitized:=sanitized||jsonb_build_array(jsonb_build_object('kind',item->>'kind','text',item->>'text',
    'grid',item->'grid','bank',item->'bank','wordLength',item->'wordLength','wordHint',item->>'wordHint',
    'options',coalesce((select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text')) from jsonb_array_elements(item->'options') o),'[]')));
  elsif op='submit' then
   ans:=args->'answers'->idx;
   if jsonb_typeof(ans) is distinct from 'array' or jsonb_array_length(ans)>12 then raise exception 'Invalid answer'; end if;
   total:=total+1000;
   if public.desk_correct(item,ans) then pts:=pts+1000;
   elsif item->>'kind'='Speed Hunt' and jsonb_array_length(ans)<=jsonb_array_length(item->'key') then
     pts:=pts+(select round(1000.0*count(distinct w)/jsonb_array_length(item->'key')) from jsonb_array_elements_text(ans) t(w) where (item->'key') ? w);
   end if;
  else raise exception 'Unknown action'; end if;
  idx:=idx+1;
 end loop;
 if op='open' then return jsonb_build_object('title',e.title,'questions',sanitized,'guest',me is null,'access',e.access); end if;
 insert into quest_private.attempts(edition,player,guest,points) values(token,me,me is null,pts);
 return jsonb_build_object('points',pts,'total',total,'guest',me is null);
end $function$
;

CREATE OR REPLACE FUNCTION public.quest_owner_review(op text, args jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
 me uuid:=auth.uid(); e quest_private.editions; note text:=btrim(args->>'reason');
begin
 perform 1 from quest_private.owner_admin a join quest_private.reviewers r on r.member=a.member
 where a.member=me for share of a,r;
 if not found then
   if op='eligible' then return 'false'; end if;
   raise exception 'Owner admin required';
 end if;
 if op='eligible' then return 'true'; end if;
 if op='mine' then
   return jsonb_build_object('pending',coalesce((select jsonb_agg(jsonb_build_object(
      'code',v.code,'title',v.title,'questions',v.questions,'created',v.created,
      'reported',exists(select from quest_private.editions prev
        where prev.owner=me and prev.quiz_id=v.quiz_id and prev.access='public' and (select n from quest_private.active_report_state(prev.code))>0))
      order by v.created desc)
     from quest_private.editions v join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
     where v.owner=me and v.access='pending' and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)),'[]'),
    'history',coalesce((select jsonb_agg(jsonb_build_object('title',l.title,'revision',l.revision,
      'time',l.decided_at,'decision',l.decision,'reason',l.reason) order by l.decided_at desc)
      from quest_private.owner_review_log l where l.actor=me),'[]'));
 end if;
 if op is distinct from 'publish' or jsonb_typeof(args->'reason') is distinct from 'string'
   or note !~ '[^[:space:]]' or length(note)>500 or (args-'reason'-'code')<>'{}'::jsonb
 then raise exception 'Provide a review reason (1–500 characters) and revision'; end if;
 -- Same lock order as share, revoke and third-party moderation.
 perform 1 from public.desk_docs d join quest_private.editions v on v.owner=d.owner and v.quiz_id=d.id
   where v.code=(args->>'code')::uuid and d.owner=me and d.kind='quiz'
   and not coalesce((d.data->>'archived')::boolean,false) for update of d;
 if not found then raise exception 'Review unavailable'; end if;
 select * into e from quest_private.editions where code=(args->>'code')::uuid and owner=me and access='pending' for update;
 if not found then raise exception 'Submission changed. Refresh and review again.'; end if;
 perform 1 from quest_private.editions where owner=me and quiz_id=e.quiz_id and access='public' for update;
 if exists(select from quest_private.editions v
   where v.owner=me and v.quiz_id=e.quiz_id and v.access='public' and (select n from quest_private.active_report_state(v.code))>0)
 then raise exception 'Resolve active reports before publishing'; end if;
 insert into quest_private.owner_review_log(revision,actor,owner,quiz_id,title,decision,reason)
 values(e.code,me,e.owner,e.quiz_id,e.title,'approve',note);
 update quest_private.editions set access='revoked' where owner=me and quiz_id=e.quiz_id and code<>e.code and access='public';
 update quest_private.editions set access='public' where code=e.code;
 return 'true';
end $function$
;

