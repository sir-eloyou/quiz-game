-- REVIEW ONLY. Add required report statements to the existing immutable-report workflow.
-- Current predecessor: public match-only quest_access. No quiz, approval, class, balance, or game edits.
begin;
set local lock_timeout='4s';

-- Legacy reports remain NULL: never invent a reason/explanation for an old report.
alter table quest_private.reports add column reason text, add column explanation text;
alter table quest_private.report_resolution_items add column reason text, add column explanation text, add column reported_at timestamptz;
-- Use the report timestamp and reporter index for a bounded submission rate without a new identity store.
create index quest_report_recent_by_reporter on quest_private.reports(reporter,reported_at desc) where reported_at is not null;

create function quest_private.valid_report_statement(reason text, explanation text) returns boolean
language sql immutable set search_path=pg_catalog,pg_temp as $statement$
 select reason in ('incorrect_answer','misleading_content','inappropriate_content','other')
   and length(explanation) between 10 and 500
   and explanation=regexp_replace(explanation,'^[[:space:]]+|[[:space:]]+$','','g')
   and explanation !~ '[<>]'
   and translate(explanation,E'\n\r\t','') !~ '[[:cntrl:]]'
   -- Prevent accidental email disclosure in the creator-facing Master Admin role.
   and explanation !~* '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}'
$statement$;
alter table quest_private.reports add constraint quest_report_statement_valid check(
 (reason is null and explanation is null) or
 (reason is not null and explanation is not null and quest_private.valid_report_statement(reason,explanation) is true));
alter table quest_private.report_resolution_items add constraint quest_resolution_statement_valid check(
 (reason is null and explanation is null) or
 (reason is not null and explanation is not null and quest_private.valid_report_statement(reason,explanation) is true));

-- The report's text and identity are not editable; existing account/edition cascade behavior is unchanged.
create trigger quest_report_statements_immutable before update on quest_private.reports
 for each row execute function quest_private.prevent_audit_mutation();
-- Snapshot the reported statement into the existing append-only resolution audit. Old audited rows remain
-- NULL; new audited statements survive a later reporter/edition cascade. Do not store reporter IDs here.
create function quest_private.snapshot_report_statement() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $snapshot$
begin
 select r.reason,r.explanation,r.reported_at into new.reason,new.explanation,new.reported_at
 from quest_private.reports r where r.report_id=new.report_id;
 if not found then raise exception 'Report changed. Refresh and review again.'; end if;
 return new;
end$snapshot$;
create trigger quest_resolution_statement_snapshot before insert on quest_private.report_resolution_items
 for each row execute function quest_private.snapshot_report_statement();

-- Existing quest_access SECURITY DEFINER function calls this private, invoker-only helper.
-- Edition lock is identical to the previous report branch; resolution and re-report are serialized.
create function quest_private.submit_report(token uuid,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,pg_temp as $submit$
declare me uuid:=student_identity_private.current_user_id(); e quest_private.editions; note text; reason_value text;
begin
 if me is null or not exists(select from auth.users u where u.id=me and not coalesce(u.is_anonymous,false))
 then raise exception 'Sign in with a verified account first';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>8192
 or jsonb_typeof(args->'code') is distinct from 'string'
 or jsonb_typeof(args->'reason') is distinct from 'string'
 or jsonb_typeof(args->'explanation') is distinct from 'string'
 or (args-'code'-'reason'-'explanation')<>'{}'::jsonb
 then raise exception 'Provide a reason and written explanation';end if;
 reason_value:=args->>'reason';
 note:=regexp_replace(args->>'explanation','^[[:space:]]+|[[:space:]]+$','','g');
 if quest_private.valid_report_statement(reason_value,note) is distinct from true
 then raise exception 'Choose a reason and enter 10–500 plain text characters without markup or email addresses';end if;
 select v.* into e from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
 where v.code=token and v.access='public' and q.kind='quiz'
   and not coalesce((q.data->>'archived')::boolean,false)
   and (v.expires is null or v.expires>clock_timestamp()) for update of v;
 if not found then raise exception 'Access denied or expired';end if;
 -- Same-account outstanding repeats remain idempotent and cannot rewrite their original statement.
 if exists(select from quest_private.reports r where r.edition=token and r.reporter=me
   and not exists(select from quest_private.report_resolution_items i where i.report_id=r.report_id)) then return 'true';end if;
 -- Bound new reports across editions/account in a rolling hour. Account lock makes this race-safe.
 -- Repeated outstanding requests do not use new-report allowance.
 perform pg_advisory_xact_lock(hashtextextended('quest-report:'||me::text,0));
 if (select count(*) from quest_private.reports r where r.reporter=me and r.reported_at>clock_timestamp()-interval '1 hour')>=20 then
   raise exception 'Too many new reports. Try again later.';end if;
 insert into quest_private.reports(edition,reporter,reason,explanation) values(token,me,reason_value,note);
 return 'true';
end$submit$;

-- Verified current moderation role only. Return individual statements (not account IDs/emails),
-- bound to exactly one edition or one resolution. Regular creators have no statement access.
create function public.quest_report_statements(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $detail$
declare me uuid:=student_identity_private.current_user_id(); is_master boolean; token uuid; result jsonb;
begin
 if me is null or not exists(select from auth.users u where u.id=me and not coalesce(u.is_anonymous,false))
 then raise exception 'Verified reviewer required';end if;
 perform 1 from quest_private.reviewers r where r.member=me for share;
 if not found then raise exception 'Verified reviewer required';end if;
 perform 1 from quest_private.owner_admin a where a.member=me for share;
 is_master:=found;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>256
 then raise exception 'Report statements unavailable';end if;
 if op='active' and jsonb_typeof(args->'code')='string' and (args-'code')='{}'::jsonb
 and (args->>'code') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   token:=(args->>'code')::uuid;
   perform 1 from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
    where v.code=token and v.access='public' and q.kind='quiz' and (is_master or v.owner<>me)
      and not coalesce((q.data->>'archived')::boolean,false) and (v.expires is null or v.expires>clock_timestamp())
    for share of v;
   if not found then raise exception 'Report statements unavailable';end if;
   select coalesce(jsonb_agg(jsonb_build_object('reportId',r.report_id,'reason',r.reason,
      'explanation',r.explanation,'reportedAt',r.reported_at) order by r.reported_at nulls first,r.report_id),'[]'::jsonb)
   into result from quest_private.reports r where r.edition=token
      and not exists(select from quest_private.report_resolution_items i where i.report_id=r.report_id);
 elsif op='history' and jsonb_typeof(args->'id')='string' and (args-'id')='{}'::jsonb
 and (args->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   token:=(args->>'id')::uuid;
   -- Independent reviewers can read only their own non-own decisions; Master Admin has all history.
   perform 1 from quest_private.report_resolution_log h where h.id=token and (is_master or (h.owner<>me and h.actor=me));
   if not found then raise exception 'Report statements unavailable';end if;
   select coalesce(jsonb_agg(jsonb_build_object('reportId',i.report_id,'reason',i.reason,
     'explanation',i.explanation,'reportedAt',coalesce(i.reported_at,r.reported_at))
     order by coalesce(i.reported_at,r.reported_at) nulls first,i.report_id),'[]'::jsonb)
   into result from quest_private.report_resolution_items i left join quest_private.reports r on r.report_id=i.report_id
   where i.resolution_id=token;
 else raise exception 'Report statements unavailable';end if;
 return result;
end$detail$;
revoke all on function quest_private.valid_report_statement(text,text),quest_private.snapshot_report_statement(),quest_private.submit_report(uuid,jsonb)
 from public,anon,authenticated;
revoke all on function public.quest_report_statements(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_report_statements(text,jsonb) to authenticated;

-- Replace only the exact report branch; old clients cannot bypass mandatory statements.
do $migration$
declare src text; replacement text; old_body text;
begin
 select btrim(prosrc,E' \n\r\t') into old_body from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure;
 if md5(old_body) is distinct from 'cdae7f9a9ff63b69e6795a03ca025cc6' then raise exception 'Unexpected quest_access version';end if;
 src:=pg_get_functiondef('public.quest_access(text,jsonb)'::regprocedure);
 replacement:=replace(src,$old$ if op='report' then
   select v.* into e from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
    where v.code=token and v.access='public' and q.kind='quiz'
      and not coalesce((q.data->>'archived')::boolean,false)
      and (v.expires is null or v.expires>clock_timestamp()) for update of v;
   if not found or me is null then raise exception 'Access denied or expired'; end if;
   -- Deduplicate only the same account's outstanding report. A new report after resolution reopens.
   insert into quest_private.reports(edition,reporter)
   select token,me where not exists(select from quest_private.reports r where r.edition=token and r.reporter=me
     and not exists(select from quest_private.report_resolution_items i where i.report_id=r.report_id));
   return 'true';
 end if;$old$,$new$ if op='report' then
   return quest_private.submit_report(token,args);
 end if;$new$);
 if replacement=src then raise exception 'Report branch unexpectedly changed';end if;
 execute replacement;
 if (select md5(btrim(prosrc,E' \n\r\t')) from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure) is distinct from 'ebd2cc4bed59407b892966765efb17aa'
 then raise exception 'Unexpected report statement function body';end if;
end $migration$;
commit;
