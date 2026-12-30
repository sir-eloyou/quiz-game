-- REVIEW ONLY, after master_admin_reports.sql. Ordinary reviewer grants only.
begin;
set local lock_timeout='4s';

create table quest_private.reviewer_role_log (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null, target uuid not null check(actor<>target),
 target_mask text not null, decision text not null check(decision in ('grant','revoke')),
 reason text not null check(reason ~ '[^[:space:]]' and length(reason) between 1 and 500),
 decided_at timestamptz not null default clock_timestamp()
);
alter table quest_private.reviewer_role_log enable row level security;
revoke all on quest_private.reviewer_role_log from public,anon,authenticated;
create trigger quest_reviewer_role_log_immutable before update or delete on quest_private.reviewer_role_log
 for each row execute function quest_private.prevent_audit_mutation();

create function public.quest_manage_reviewers(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare me uuid:=auth.uid(); target_id uuid; email_input text; checked_email text;
 verified boolean; currently_reviewer boolean; snapshot text; note text; mask text;
begin
 -- Designated singleton, existing reviewer membership, and an effective session UID are all mandatory.
 perform 1 from quest_private.owner_admin a join quest_private.reviewers r on r.member=a.member
 where a.member=me for share of a,r;
 if not found then raise exception 'Master admin required'; end if;
 if op='history' and args='{}'::jsonb then
   return coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'target',h.target_mask,
      'action',h.decision,'reason',h.reason,'time',h.decided_at) order by h.decided_at desc,h.id)
     from (select * from quest_private.reviewer_role_log order by decided_at desc,id limit 100) h),'[]'::jsonb);
 end if;
 if op is null or op not in ('lookup','grant','revoke') or jsonb_typeof(args) is distinct from 'object'
   or jsonb_typeof(args->'email') is distinct from 'string' then raise exception 'Provide an exact account email'; end if;
 email_input:=lower(btrim(args->>'email'));
 if length(email_input)>254 or email_input !~ '^[^[:space:]@]+@[^[:space:]@]+$' then raise exception 'Provide an exact account email'; end if;
 if op='lookup' and (args-'email')<>'{}'::jsonb then raise exception 'Provide only the exact account email'; end if;
 if op<>'lookup' and (jsonb_typeof(args->'reason') is distinct from 'string'
   or jsonb_typeof(args->'snapshot') is distinct from 'string' or (args-'email'-'reason'-'snapshot')<>'{}'::jsonb)
 then raise exception 'Confirm a current account and written reason'; end if;
 -- No directory browse: one case-insensitive exact email lookup, reject ambiguity.
 if (select count(*) from auth.users u where lower(u.email)=email_input and u.deleted_at is null
     and not coalesce(u.is_anonymous,false))<>1 then return jsonb_build_object('available',false); end if;
 select u.id,lower(u.email),(u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp()))
 into target_id,checked_email,verified from auth.users u
 where lower(u.email)=email_input and u.deleted_at is null and not coalesce(u.is_anonymous,false) for update of u;
 if not found or target_id=me or exists(select from quest_private.owner_admin where member=target_id) then
   return jsonb_build_object('available',false);
 end if;
 select exists(select from quest_private.reviewers where member=target_id) into currently_reviewer;
 -- Permit removing existing reviewer membership even if the account is no longer verified.
 -- Do not disclose unverified non-reviewer account existence.
 if not verified and not currently_reviewer then return jsonb_build_object('available',false); end if;
 snapshot:=md5(target_id::text||':'||checked_email||':'||currently_reviewer::text||':'||verified::text);
 if op='lookup' then return jsonb_build_object('available',true,'reviewer',currently_reviewer,'grantEligible',verified,'snapshot',snapshot); end if;
 note:=btrim(args->>'reason');
 if note !~ '[^[:space:]]' or length(note)>500 then raise exception 'Provide a reason (1–500 characters)'; end if;
 if snapshot is distinct from args->>'snapshot' then raise exception 'Account or role changed. Look up again.'; end if;
 if op='grant' and (not verified or currently_reviewer) then raise exception 'Reviewer grant unavailable'; end if;
 if op='revoke' and not currently_reviewer then raise exception 'Reviewer revoke unavailable'; end if;
 -- Master role cannot be assigned through this endpoint, and self can never be targeted.
 if op='grant' then insert into quest_private.reviewers(member) values(target_id);
 else delete from quest_private.reviewers where member=target_id; end if;
 mask:=left(split_part(checked_email,'@',1),1)||'***@'||split_part(checked_email,'@',2);
 insert into quest_private.reviewer_role_log(actor,target,target_mask,decision,reason)
 values(me,target_id,mask,op,note);
 return jsonb_build_object('changed',true,'reviewer',op='grant');
end$$;
revoke all on function public.quest_manage_reviewers(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_manage_reviewers(text,jsonb) to authenticated;
commit;
