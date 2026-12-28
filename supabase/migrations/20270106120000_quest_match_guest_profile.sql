begin;
-- Update only the exact verified Phase 4 1v1 function. This migration is a
-- separate review candidate, not safe to apply over unpublished group work.
do $migration$
declare original text; changed text;
begin
 select pg_get_functiondef('public.quest_match(text,jsonb)'::regprocedure) into original;
 if original is null or position($old$nick text:=args->>'nickname';$old$ in original)=0 or position($old$nick is null or nick not in ('Blue Comet','Sunny Owl','Mint Fox','Gold Star','Sky Panda','Red Rocket') or
      hero is null or hero not in ('fox','panda','robot','ot-deborah')$old$ in original)=0 or position($old$if m.players->0->>'name'=nick then player:=player||jsonb_build_object('name',nick||' 2'); end if;$old$ in original)=0 then
   raise exception 'Guest profile review requires exact Phase4 matchmaking function; integrate explicitly with group changes';
 end if;
 changed:=replace(original,$old$nick text:=args->>'nickname';$old$,$new$nick text:=btrim(args->>'nickname');$new$);
 changed:=replace(changed,$old$nick is null or nick not in ('Blue Comet','Sunny Owl','Mint Fox','Gold Star','Sky Panda','Red Rocket') or
      hero is null or hero not in ('fox','panda','robot','ot-deborah')$old$,$new$nick is null or nick !~ '^[A-Za-z][A-Za-z0-9 _-]{1,19}$' or nick ~ '[0-9]{5,}' or
      regexp_replace(lower(nick),'[^a-z]','','g') ~ '(fuck|shit|bitch|cunt|nigger|nigga|faggot|kike)' or
      hero is null or hero not in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas')$new$);
 changed:=replace(changed,$old$Choose a listed nickname, hero and mode.$old$,$new$Choose a safe nickname, available hero and mode.$new$);
 changed:=replace(changed,$old$if m.players->0->>'name'=nick then player:=player||jsonb_build_object('name',nick||' 2'); end if;$old$,$new$if lower(m.players->0->>'name')=lower(nick) then player:=player||jsonb_build_object('name',rtrim(left(nick,18))||' 2'); end if;$new$);
 execute changed;
end $migration$;
commit;
