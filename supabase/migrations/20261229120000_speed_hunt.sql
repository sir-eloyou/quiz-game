begin;
-- Extend the existing locked answer transition. Accuracy and streaks still require the full set.
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 anchor text:=$old$me:=jsonb_set(me,array['answers',g.idx::text],jsonb_build_object('value',a,$old$;
begin
 if array_length(string_to_array(src,anchor),1) is distinct from 2 then raise exception 'Unexpected answer transition'; end if;
 src:=replace(src,anchor,$new$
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
 $new$||anchor);
 execute src;
end $patch$;
commit;
