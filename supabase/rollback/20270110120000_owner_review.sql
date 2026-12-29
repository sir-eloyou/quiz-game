begin;
set local lock_timeout='4s';
drop function public.quest_owner_review(text,jsonb);
drop trigger quest_changed_draft on public.desk_docs;
drop trigger quest_revision_guard on quest_private.editions;
drop function quest_private.invalidate_pending(),quest_private.guard_revision();
drop table quest_private.owner_admin;
-- Keep private audit evidence and all existing decisions intact.
commit;
