begin;
-- Both entry points require the reviewed nickname and hero checks. Abort on drift.
create function quest_private.safe_guest(nick text, hero text) returns boolean
language sql immutable set search_path=pg_catalog as $$
 select not (nick is null or nick !~ '^[A-Za-z][A-Za-z0-9 _-]{1,19}$' or nick ~ '[0-9]{5,}' or
      regexp_replace(lower(nick),'[^a-z]','','g') ~ '(fuck|shit|bitch|cunt|nigger|nigga|faggot|kike)' or hero is null or quest_private.screen_hero(hero)<>hero)
$$;
revoke all on function quest_private.safe_guest(text,text) from public,anon,authenticated;
do $migration$
declare original text; changed text; target regprocedure;
begin
 foreach target in array array['public.quest_match(text,jsonb)'::regprocedure,'public.quest_group(text,jsonb)'::regprocedure] loop
  original:=pg_get_functiondef(target);
  changed:=replace(original,$old$nick text:=args->>'nickname';$old$,$new$nick text:=btrim(args->>'nickname');$new$);
  if changed=original then raise exception 'Unexpected nickname declaration in %',target;end if;
  original:=changed;
  changed:=replace(original,$old$nick is null or nick not in ('Blue Comet','Sunny Owl','Mint Fox','Gold Star','Sky Panda','Red Rocket') or
      hero is null or hero not in ('fox','panda','robot','ot-deborah')$old$,$new$not quest_private.safe_guest(nick,hero)$new$);
  if changed=original then raise exception 'Unexpected validation in %',target;end if;
  original:=replace(changed,'Choose a listed nickname, hero and mode.','Choose a safe nickname, available hero and mode.');
  if target='public.quest_match(text,jsonb)'::regprocedure then
   changed:=replace(original,$old$if m.players->0->>'name'=nick then player:=player||jsonb_build_object('name',nick||' 2'); end if;$old$,$new$if lower(m.players->0->>'name')=lower(nick) then player:=player||jsonb_build_object('name',rtrim(left(nick,18))||' 2'); end if;$new$);
  else
   changed:=replace(original,$old$for i in 2..50 loop
     exit when not exists(select from jsonb_array_elements(m.players) p where p->>'name'=player->>'name');
     player:=player||jsonb_build_object('name',nick||' '||i);
   end loop;$old$,$new$for i in 2..51 loop
     exit when not exists(select from jsonb_array_elements(m.players) p where lower(p->>'name')=lower(player->>'name'));
     player:=player||jsonb_build_object('name',rtrim(left(nick,19-length(i::text)))||' '||i);
   end loop;$new$);
  end if;
  if changed=original then raise exception 'Unexpected display names in %',target;end if;
  execute changed;
 end loop;
end $migration$;
commit;
