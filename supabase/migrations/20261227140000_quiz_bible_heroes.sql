-- Expand the existing allowlists only. Preserve existing classic, collectible and Book of Mormon IDs and records.
-- Apply before frontend rollout after review; this transaction never updates profile/score rows.
begin;
set local lock_timeout='5s';
do $guard$
declare
  definition text := pg_get_constraintdef((select oid from pg_constraint where conrelid='public.players'::regclass and conname='players_character_id_check'));
begin
  if definition is distinct from $expected$CHECK ((character_id = ANY (ARRAY['fox'::text, 'panda'::text, 'dino'::text, 'robot'::text, 'cat'::text, 'penguin'::text, 'frog'::text, 'astronaut'::text, 'scripture-nephi'::text, 'scripture-lehi'::text, 'scripture-sariah'::text, 'scripture-king-benjamin'::text, 'scripture-ammon'::text, 'scripture-helaman'::text, 'scripture-captain-moroni'::text, 'scripture-moroni'::text])))$expected$ then
    raise exception 'Unexpected existing classic avatar constraint';
  end if;
end $guard$;
alter table public.players drop constraint players_character_id_check;
alter table public.players add constraint players_character_id_check check(character_id in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas'));
do $patch$
declare
  src text := pg_get_functiondef('public.join_game(text,text,text,text,text)'::regprocedure);
  old text := $old$if v_character not in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni') then$old$;
  new text := $new$if v_character not in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas') then$new$;
begin
  if array_length(string_to_array(src,old),1) is distinct from 2 then raise exception 'Unexpected classic avatar validator'; end if;
  execute replace(src,old,new);
end $patch$;
do $patch$
declare
  src text := pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
  old text := $old$starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni'];$old$;
  new text := $new$starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas'];$new$;
begin
  if array_length(string_to_array(src,old),1) is distinct from 2 then raise exception 'Unexpected classroom avatar validator'; end if;
  execute replace(src,old,new);
end $patch$;
commit;
