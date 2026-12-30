-- Revert only this exact guard if specifically authorized; preserve existing reports and attempts.
begin;
do $migration$
declare src text; replacement text;
begin
 if (select md5(btrim(prosrc,E' \n\r\t')) from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure) is distinct from 'cdae7f9a9ff63b69e6795a03ca025cc6' then raise exception 'Unexpected match-only function body';end if;
 src:=pg_get_functiondef('public.quest_access(text,jsonb)'::regprocedure);
 replacement:=replace(src,$guard$ -- Public editions are match-only: legacy open calls get discovery metadata, never prompts or scoring.
 if e.access='public' and op='open' then
   return jsonb_build_object('title',e.title,'access','public','count',jsonb_array_length(e.questions),'questions','[]'::jsonb,'guest',me is null);
 elsif e.access='public' and op='submit' then
   raise exception 'Public quizzes are available through Find Match only';
 end if;
 if op='submit' and (jsonb_typeof(args->'answers') is distinct from 'array' or$guard$,$needle$ if op='submit' and (jsonb_typeof(args->'answers') is distinct from 'array' or$needle$);
 if replacement=src then raise exception 'Public practice guard not found';end if;
 execute replacement;
 if (select md5(btrim(prosrc,E' \n\r\t')) from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure) is distinct from '74c48ce817c1201b6aac732ad91ab72e' then raise exception 'Unexpected original function body';end if;
end $migration$;
commit;
