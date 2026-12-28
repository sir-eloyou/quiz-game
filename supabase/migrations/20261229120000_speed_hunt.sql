-- Apply only during a drained maintenance window. See scripts/rollback/speed-hunt.md.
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
  expected constant text := 'a9f1af8f3365e944debeb367de890f607141024cfd1b08c896f11cdf151503d1';
  desired constant text := '95d1e09f3923cb74298e85b636165dfe005c44e3712a31fec526819027c36141';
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
  src := replace(src, anchor, $insert$-- phase8:begin-speed-hunt
 if q->>'kind'='Speed Hunt' and not good and jsonb_array_length(q->'key') between 2 and 6
    and jsonb_array_length(a)<=jsonb_array_length(q->'key')
    and not (g.challenge='survival' and coalesce(me->>'lives','3')='0') then
    select round((q->>'points')::numeric*count(distinct word)/jsonb_array_length(q->'key')) into pts
    from jsonb_array_elements_text(a) as answers(word) where (q->'key') ? word;
    if g.quiz->>'speed'='true' then
      pts:=round(pts*(1.0-0.5*(case when active_power='freeze' then (me->>'freezeMs')::bigint else elapsed end)/duration));
    end if;
    if active_power='double' or g.round_bonus in ('double','final') then pts:=pts*2; end if;
 end if;
 -- phase8:end-speed-hunt
   $insert$ || anchor);
  if encode(sha256(convert_to(src, 'UTF8')), 'hex') is distinct from desired then
    raise exception 'Unexpected generated definition';
  end if;
  execute src;
  if pg_get_functiondef(target) is distinct from src then
    raise exception 'Function verification failed';
  end if;
end $patch$;
commit;
