-- Disable new access/snapshotting if explicitly required. Existing snapshots retained.
begin;
revoke execute on function public.quest_public_study_guides(uuid[]),public.quest_public_study_guide(uuid) from anon,authenticated;
revoke execute on function public.quest_review_study_guide(uuid) from authenticated;
alter table quest_private.editions disable trigger quest_study_guide_snapshot;
commit;
