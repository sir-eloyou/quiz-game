-- REVIEW ONLY. Aggregate released line progress and the selected card's
-- released draw. No answers, account IDs or open-round draws are exposed.
begin;
set local lock_timeout='4s';
do $patch$
declare d text; a text; b text; patches text[][]; i integer;
begin
 d:=pg_get_functiondef('classroom_private.bingo_signal(text,uuid)'::regprocedure);
 patches:=array[
  array[$a$all_cols integer[]:='{}'; near_count integer:=0; has_near boolean;$a$,
        $b$all_cols integer[]:='{}'; near_count integer:=0; has_near boolean; best_gap integer:=5;$b$],
  array[$a$cols:=classroom_private.bingo_near_columns(rec.card,marks);$a$,
        $b$best_gap:=least(best_gap,classroom_private.bingo_spotlight_gap(rec.card,marks));
   cols:=classroom_private.bingo_near_columns(rec.card,marks);$b$],
  array[$a$and classroom_private.bingo_line(rec.card3,marks)) then continue;end if;$a$,
        $b$and classroom_private.bingo_line(rec.card3,marks)) then best_gap:=0;continue;end if;$b$],
  array[$a$cols:=classroom_private.bingo_near_columns(card,marks);$a$,
        $b$best_gap:=least(best_gap,classroom_private.bingo_spotlight_gap(card,marks));
    cols:=classroom_private.bingo_near_columns(card,marks);$b$],
  array[$a$'near',near_count);$a$,
        $b$'near',near_count,'progress',greatest(0,least(100,(5-best_gap)*20)));$b$]
 ];
 for i in 1..array_length(patches,1) loop
  a:=patches[i][1];b:=patches[i][2];
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Bingo signal baseline mismatch: %',left(a,65);end if;
  d:=replace(d,a,b);
 end loop;
 execute d;
 d:=pg_get_functiondef('classroom_private.bingo_spotlight(text,uuid)'::regprocedure);
 patches:=array[
  array[$a$priority integer; best_key text;$a$,
        $b$priority integer; best_key text; best_draw integer; draw_key text;$b$],
  array[$a$if stage not in ('reveal','finished') then return null;end if;$a$,
        $b$if stage not in ('reveal','finished') then return null;end if;
 draw_key:=case when b.cycle>0 then 'ot:'||b.cycle||':'||b.turn else 'main:'||g.idx end;$b$],
  array[$a$priority:=case when gap<=2 then 0 else 1 end;$a$,
        $b$priority:=case when gap<=2 then 0 when cardinality(marks)>0 then 1 else 2 end;$b$],
  array[$a$best:=card;best_marks:=marks;best_gap:=gap;best_tie:=tie;$a$,
        $b$best:=card;best_marks:=marks;best_gap:=gap;best_tie:=tie;
    best_draw:=case when jsonb_typeof(rec.log->draw_key)='number' then (rec.log->>draw_key)::integer else null end;$b$],
  array[$a$'away',best_gap);$a$,$b$'away',best_gap,'lastDraw',best_draw);$b$]
 ];
 for i in 1..array_length(patches,1) loop
  a:=patches[i][1];b:=patches[i][2];
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Bingo spotlight baseline mismatch: %',left(a,65);end if;
  d:=replace(d,a,b);
 end loop;
 execute d;
end$patch$;
commit;
