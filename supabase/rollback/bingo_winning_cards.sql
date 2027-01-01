-- Rollback removes only this feature's sharing setting, not games or rewards.
begin;
set local lock_timeout='4s';
drop function if exists public.bingo_winning_cards(text,uuid);
drop function if exists public.bingo_share_winners(text,boolean);
alter table classroom_private.bingo_rooms drop column if exists winner_screen;
commit;
