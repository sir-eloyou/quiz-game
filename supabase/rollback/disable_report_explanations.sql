-- Emergency disable statement read endpoint only. Keep required report submission and immutable audit data.
-- Roll back related UI separately. Do not restore old no-explanation report bypass or discard stored reports.
begin;
revoke execute on function public.quest_report_statements(text,jsonb) from authenticated;
commit;
