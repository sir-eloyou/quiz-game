-- Only before granting a single durable entitlement. After import, retain receipts and disable entry point instead.
begin;
revoke execute on function public.quest_hero_collection() from authenticated;
revoke execute on function hero_collection_private.snapshot() from authenticated;
commit;
