-- REVIEW ONLY. One card and its game display name, chosen randomly per reveal from eligible
-- players. Prefer players one or two squares away; otherwise show any card.
-- Preserve host/TV authorization and released-mark restrictions. No account IDs are returned.
begin;
set local lock_timeout='4s';
do $patch$
declare d text; a text; b text; patches text[][]; i integer;
begin
 d:=pg_get_functiondef('classroom_private.bingo_spotlight(text,uuid)'::regprocedure);
 patches:=array[
  array['gap integer; best_gap integer:=3; tie text; best_tie text;',
        'gap integer; best_gap integer:=6; tie text; best_tie text; best_priority integer:=2; priority integer; best_key text;'],
  array['t.round_log log,t.won_at','t.round_log log,t.won_at,t.team::text seat_key'],
  array['s.draw_log,s.won_at','s.draw_log,s.won_at,s.player::text'],
  array['if gap not between 1 and 2 then continue;end if;',
        'if gap not between 1 and 5 then continue;end if;']
 ];
 -- Each seat has the same random priority, even if it owns multiple cards.
 -- The closest card is preferred within the selected seat.
 for i in 1..array_length(patches,1) loop
  a:=patches[i][1];b:=patches[i][2];
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Spotlight baseline mismatch: %',left(a,70);end if;
  d:=replace(d,a,b);
 end loop;
 a:=$a$tie:=md5(g.code||':'||g.idx||':'||b.cycle||':'||b.turn||':'||card::text);$a$;
 b:=$b$priority:=case when gap<=2 then 0 else 1 end;
   tie:=md5(g.code||':'||g.idx||':'||b.cycle||':'||b.turn||':'||rec.seat_key);$b$;
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Spotlight tie baseline mismatch';end if;
 d:=replace(d,a,b);
 a:=$a$if gap<best_gap or (gap=best_gap and (best_tie is null or tie<best_tie)) then$a$;
 b:=$b$if priority<best_priority or (priority=best_priority and
    (best_tie is null or tie<best_tie or (tie=best_tie and gap<best_gap))) then
    best_priority:=priority;best_key:=rec.seat_key;$b$;
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Spotlight selection baseline mismatch';end if;
 d:=replace(d,a,b);
 a:=$a$jsonb_build_object('card',to_jsonb(best),'marked',$a$;
 b:=$b$jsonb_build_object('card',to_jsonb(best),'name',
  case when b.team_count>0 then 'Team '||(best_key::integer+1)::text
   else (select left(p->>'name',40) from jsonb_array_elements(g.players) p where p->>'id'=best_key limit 1) end,'marked',$b$;
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Spotlight name baseline mismatch';end if;
 d:=replace(d,a,b);
 execute d;
end$patch$;
commit;
