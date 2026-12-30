-- Disable new choices without deleting stored preferences, receipts or changing active/historical seat snapshots.
begin;
update hero_collection_private.play_settings set enabled=false where singleton;
revoke execute on function public.quest_hero_play(text,jsonb),hero_collection_private.play(text,jsonb) from authenticated;
revoke execute on function public.quest_hero_journey(),hero_collection_private.journey() from authenticated;
commit;
