-- Extend the current wardrobe validator without replacing newer game logic.
-- Six feature indices in order: shape, eyes, irises, brows, nose, mouth.
do $migration$
declare
  definition text := pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
  old_check text := $old$(args->'look')-array['characterId','color','item','hair','outfit']::text[] <> '{}'::jsonb$old$;
  new_check text := $new$(args->'look')-array['characterId','color','item','hair','outfit','face']::text[] <> '{}'::jsonb
     or ((args->'look') ? 'face' and (
       jsonb_typeof(args->'look'->'face') is distinct from 'string'
       or (args->'look'->>'face') !~ '^[0-4]{4}[0-3][0-4]$'
     ))$new$;
begin
  if array_length(string_to_array(definition,old_check),1) is distinct from 2 then
    raise exception 'Expected exactly one wardrobe validation clause';
  end if;
  execute replace(definition, old_check, new_check);
end
$migration$;
