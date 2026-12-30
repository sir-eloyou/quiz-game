-- Emergency disable of NEW entry points only; preserve original reports and all audits.
-- Roll back the accompanying web UI separately. Leave active-report semantics intact.
begin;
revoke execute on function public.quest_master_reports(text,jsonb),public.quest_manage_reviewers(text,jsonb) from authenticated;
commit;
