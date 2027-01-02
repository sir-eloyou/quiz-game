-- Review only. Save pg_get_functiondef('classroom_private.bingo_spotlight(text,uuid)'::regprocedure)
-- before applying. Re-execute that exact definition to roll back. No seat or ticket changes.
begin;
set local lock_timeout='4s';
do $patch$
declare
 d text:=pg_get_functiondef('classroom_private.bingo_spotlight(text,uuid)'::regprocedure);
 anchor text:=$old$jsonb_build_object('card',to_jsonb(best),'name',$old$;
 replacement text:=$new$jsonb_build_object('card',to_jsonb(best),'look',
 case when b.team_count=0 then (
  select jsonb_strip_nulls(jsonb_build_object(
   'characterId',v->>'characterId',
   'color',case when v->>'color' in ('red','orange','yellow','green','teal','blue','purple','pink') then v->>'color' end,
   'item',case when v->>'item' in ('none','hat','glasses','crown','halo','phones') then v->>'item' end,
   'hair',case when v->>'hair' in ('short','tails','buns','spikes') then v->>'hair' end,
   'outfit',case when v->>'outfit' in ('hoodie','armor','scarf','suit') then v->>'outfit' end,
   'face',case when v->>'face' ~ '^[0-4]{4}[0-3][0-4]$' then v->>'face' end))
  from (select p->'look' v from jsonb_array_elements(g.players) p where p->>'id'=best_key limit 1) chosen
  where v->>'characterId' in ('fox','panda','dino','robot','cat','penguin','frog','astronaut','bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun','scripture-nephi','scripture-lehi','scripture-sariah','scripture-king-benjamin','scripture-ammon','scripture-helaman','scripture-captain-moroni','scripture-moroni','ot-deborah','ot-ruth','ot-esther','ot-hannah','ot-abigail','ot-miriam','ot-moses','ot-joshua','ot-samuel','ot-david','ot-joseph','ot-daniel','nt-mary-magdalene','nt-martha','nt-lydia','nt-priscilla','nt-phoebe','nt-tabitha','nt-peter','nt-paul','nt-john','nt-matthew','nt-timothy','nt-barnabas','mastery-esther-courage','mastery-moses-covenant','mastery-paul-witness')
 ) end,'name',$new$;
begin
 if strpos(d,replacement)>0 then return;end if;
 if (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1
    or strpos(d,'best_key:=rec.seat_key')=0 or strpos(d,'gap not between 0 and 4')=0 then
  raise exception 'Unexpected spotlight definition';
 end if;
 execute replace(d,anchor,replacement);
end $patch$;
commit;
