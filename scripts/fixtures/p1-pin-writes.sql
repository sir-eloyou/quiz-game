-- Benchmark fixture only. No release migration. Keep the PIN check, locks,
-- lockout, owner and roster checks. Skip only the already-clean reset.
do $test$
declare
  src text;
  anchor constant text := 'update public.desk_pins set failures=0,retry=null where owner=g.owner and class_id=credential.class_id and student=sid;';
begin
  if current_database() <> 'capacity_fixture' or current_user <> 'synthetic' then
    raise exception 'Requires disposable synthetic capacity fixture';
  end if;
  src := pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
  if array_length(string_to_array(src,anchor),1) is distinct from 2 then
    raise exception 'Unexpected join implementation';
  end if;
  execute replace(src,anchor,
    'if credential.failures is distinct from 0 or credential.retry is not null then '||anchor||' end if;');
end
$test$;
