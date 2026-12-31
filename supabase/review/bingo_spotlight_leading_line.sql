-- REVIEW ONLY. Show only cards matching the room's leading line progress.
-- Zero progress has no spotlight. A completed line is eligible at 100%.
-- Existing authorization, released-draw filtering and grants are unchanged.
begin;
set local lock_timeout='4s';
do $patch$
declare d text; a text; b text; pairs text[][]; i integer;
begin
 d:=pg_get_functiondef('classroom_private.bingo_spotlight(text,uuid)'::regprocedure);
 pairs:=array[
  array[$old$  if rec.won_at is not null then continue;end if;
$old$,$new$$new$],
  array[$old$  if classroom_private.bingo_line(rec.card,marks)
   or (rec.card2 is not null and classroom_private.bingo_line(rec.card2,marks))
   or (rec.card3 is not null and classroom_private.bingo_line(rec.card3,marks)) then continue;end if;
$old$,$new$$new$],
  array[$old$gap:=classroom_private.bingo_spotlight_gap(card,marks);
   if gap not between 1 and 5 then continue;end if;$old$,$new$gap:=classroom_private.bingo_spotlight_gap(card,marks);
   if gap not between 0 and 4 then continue;end if;$new$],
  array[$old$   priority:=case when gap<=2 then 0 when cardinality(marks)>0 then 1 else 2 end;
   tie:=md5(g.code||':'||g.idx||':'||b.cycle||':'||b.turn||':'||rec.seat_key);
   if priority<best_priority or (priority=best_priority and
    (best_tie is null or tie<best_tie or (tie=best_tie and gap<best_gap))) then
    best_priority:=priority;best_key:=rec.seat_key;$old$,$new$   tie:=md5(g.code||':'||g.idx||':'||b.cycle||':'||b.turn||':'||rec.seat_key||':'||card::text);
   if gap<best_gap or (gap=best_gap and (best_tie is null or tie<best_tie)) then
    best_key:=rec.seat_key;$new$]
 ];
 for i in 1..array_length(pairs,1) loop
  a:=pairs[i][1];b:=pairs[i][2];
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then
   raise exception 'Bingo spotlight baseline mismatch at patch %',i;
  end if;
  d:=replace(d,a,b);
 end loop;
 execute d;
end$patch$;
commit;
