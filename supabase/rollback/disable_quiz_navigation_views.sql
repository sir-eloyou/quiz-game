begin;
revoke execute on function public.quest_moderation_role(),public.quest_my_class_access(),public.quest_my_public_editions() from authenticated;
commit;
