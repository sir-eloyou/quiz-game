begin;
set local lock_timeout='4s';
-- One designated UUID. Removing the underlying reviewer also removes the designation.
create table quest_private.owner_admin (
 singleton boolean primary key default true check(singleton),
 member uuid not null unique references quest_private.reviewers(member) on delete cascade
);
-- No cascade: preserve evidence even after the original quiz is deleted.
create table quest_private.owner_review_log (
 revision uuid primary key, actor uuid not null, owner uuid not null check(actor=owner),
 quiz_id uuid not null, title text not null, decision text not null check(decision='approve'),
 decided_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(reason) between 1 and 500 and reason ~ '[^[:space:]]')
);
alter table quest_private.owner_admin enable row level security;
alter table quest_private.owner_review_log enable row level security;
revoke all on quest_private.owner_admin,quest_private.owner_review_log from public,anon,authenticated;

-- Edition code identifies an immutable snapshot. Never publish an edited snapshot in place.
create function quest_private.guard_revision() returns trigger language plpgsql
set search_path=pg_catalog,pg_temp as $$
begin
 if (new.code,new.owner,new.quiz_id,new.title,new.questions,new.guests,new.class_id,new.created,new.expires)
 is distinct from (old.code,old.owner,old.quiz_id,old.title,old.questions,old.guests,old.class_id,old.created,old.expires)
 then raise exception 'Submit a new edition'; end if;
 if new.access='public' and old.access<>'public' and new.owner=auth.uid() and
    (old.access<>'pending' or not exists(select from quest_private.owner_review_log l
      where l.revision=new.code and l.actor=new.owner and l.quiz_id=new.quiz_id))
 then raise exception 'Missing owner review'; end if;
 return new;
end $$;
create trigger quest_revision_guard before update on quest_private.editions
 for each row execute function quest_private.guard_revision();

-- Drop stale pending requests on a changed quiz. Already published editions remain frozen.
create function quest_private.invalidate_pending() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
begin
 update quest_private.editions set access='revoked'
 where owner=old.owner and quiz_id=old.id and access='pending';
 return new;
end $$;
create trigger quest_changed_draft after update on public.desk_docs for each row
 when (old.kind='quiz' and (old.data is distinct from new.data or old.kind<>new.kind))
 execute function quest_private.invalidate_pending();
revoke all on function quest_private.invalidate_pending(),quest_private.guard_revision() from public,anon,authenticated;

create function public.quest_owner_review(op text,args jsonb default '{}') returns jsonb
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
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
      'reported',exists(select from quest_private.editions prev join quest_private.reports rep on rep.edition=prev.code
        where prev.owner=me and prev.quiz_id=v.quiz_id and prev.access='public'))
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
 if exists(select from quest_private.editions v join quest_private.reports r on r.edition=v.code
   where v.owner=me and v.quiz_id=e.quiz_id and v.access='public')
 then raise exception 'Independent review of reports required'; end if;
 insert into quest_private.owner_review_log(revision,actor,owner,quiz_id,title,decision,reason)
 values(e.code,me,e.owner,e.quiz_id,e.title,'approve',note);
 update quest_private.editions set access='revoked' where owner=me and quiz_id=e.quiz_id and code<>e.code and access<>'revoked';
 update quest_private.editions set access='public' where code=e.code;
 return 'true';
end $$;
revoke all on function public.quest_owner_review(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_owner_review(text,jsonb) to authenticated;
commit;
