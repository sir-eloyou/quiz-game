-- Disable Phase 2 without deleting durable defaults/entitlements or refunding already completed purchases.
begin;
revoke execute on function public.quest_hero_collection_manage(text,jsonb) from authenticated;
revoke execute on function hero_collection_private.manage(text,jsonb) from authenticated;
commit;
