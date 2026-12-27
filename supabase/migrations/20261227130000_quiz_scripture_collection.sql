-- Add free educational avatars. Existing character IDs, data and balances remain unchanged.
begin;
alter table public.players drop constraint players_character_id_check;
alter table public.players add constraint players_character_id_check
check(character_id in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni'));
do $patch$
declare
  src text := pg_get_functiondef('public.join_game(text,text,text,text,text)'::regprocedure);
  old text := $old$if v_character not in ('fox', 'panda', 'dino', 'robot', 'cat', 'penguin', 'frog', 'astronaut') then$old$;
  new text := $new$if v_character not in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni') then$new$;
begin
  if array_length(string_to_array(src,old),1) is distinct from 2 then raise exception 'Unexpected classic avatar validator'; end if;
  execute replace(src,old,new);
end $patch$;
do $patch$
declare
  src text := pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
  old text := $old$starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut'];$old$;
  new text := $new$starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni'];$new$;
begin
  if array_length(string_to_array(src,old),1) is distinct from 2 then raise exception 'Unexpected classroom avatar validator'; end if;
  execute replace(src,old,new);
end $patch$;
commit;

