-- Rollback only during a drained maintenance window. See scripts/rollback/speed-hunt.md.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, pg_temp;
set local row_security = off;
lock table public.desk_games in share row exclusive mode;
do $patch$
declare
  target constant regprocedure := 'classroom_private.run(text,jsonb)'::regprocedure;
  src text := pg_get_functiondef(target);
  fingerprint text := encode(sha256(convert_to(src, 'UTF8')), 'hex');
  expected constant text := '95d1e09f3923cb74298e85b636165dfe005c44e3712a31fec526819027c36141';
  desired constant text := 'a9f1af8f3365e944debeb367de890f607141024cfd1b08c896f11cdf151503d1';
  anchor constant text := $old$me:=jsonb_set(me,array['answers',g.idx::text],jsonb_build_object('value',a,$old$;
begin
  -- Include archived, paused and lobby rooms.
  if exists (select from public.desk_games where phase is distinct from 'finished') then
    raise exception 'Unfinished classroom rooms exist';
  end if;
  if fingerprint = desired then return; end if;
  if fingerprint is distinct from expected or
     array_length(string_to_array(src, anchor), 1) is distinct from 2 then
    raise exception 'Unexpected classroom function definition';
  end if;
  src := overlay(src placing '' from strpos(src, '-- phase8:begin-speed-hunt')
                 for strpos(src, anchor) - strpos(src, '-- phase8:begin-speed-hunt'));
  if encode(sha256(convert_to(src, 'UTF8')), 'hex') is distinct from desired then
    raise exception 'Unexpected generated definition';
  end if;
  execute src;
  if pg_get_functiondef(target) is distinct from src then
    raise exception 'Function verification failed';
  end if;
end $patch$;
commit;
