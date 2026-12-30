-- PRE-RELEASE SYNTHETIC FIXTURE ONLY. Removal invalidates short aliases.
-- For a live UI rollback retain additive registry and immutable aliases.
begin;
drop trigger cq_short_room_created on public.desk_games;
drop trigger cq_short_classic_created on public.games;
drop trigger cq_short_public_edition on quest_private.editions;
drop function public.cq_resolve_short_code(text,text);
drop function public.cq_public_quiz_codes(uuid[]);
drop function public.cq_room_short_code(text);
drop function quest_private.make_room_short_code();
drop function quest_private.make_quiz_short_code();
drop function quest_private.assign_short_code(text,text,uuid,uuid);
drop function quest_private.random_short_code();
drop function quest_private.take_short_limit(text,int,timestamptz);
drop table quest_private.short_codes;
drop table quest_private.short_code_limits;
commit;
