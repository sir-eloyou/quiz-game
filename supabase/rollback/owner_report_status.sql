-- This rollback removes only the new read endpoint; report records stay intact.
begin;
drop function if exists public.quest_owner_report_status();
commit;
