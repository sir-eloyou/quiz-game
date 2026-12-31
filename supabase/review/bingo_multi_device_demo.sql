-- REVIEW ONLY. Requires the existing classroom_bingo and classroom_bingo_tv.
-- No public editions, class rosters, grades, wallet credits or purchases.
begin;
create function classroom_private.host_bingo_demo(teams integer) returns text
language plpgsql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
declare uid uuid:=auth.uid(); room_code text; n integer; v_card integer[];
 questions jsonb:=$questions$[{"kind":"Multiple choice","text":"Who built the ark before the flood?","seconds":30,"points":1000,"note":"Genesis 6:14","options":[{"id":"a","text":"Noah","match":""},{"id":"b","text":"Moses","match":""},{"id":"c","text":"David","match":""},{"id":"d","text":"Jonah","match":""}],"key":["a"]},{"kind":"Multiple choice","text":"Who interpreted Pharaoh's dreams?","seconds":30,"points":1000,"note":"Genesis 41:14–32","options":[{"id":"a","text":"Aaron","match":""},{"id":"b","text":"Joseph","match":""},{"id":"c","text":"Joshua","match":""},{"id":"d","text":"Samuel","match":""}],"key":["b"]},{"kind":"Multiple choice","text":"Who led Israel out of Egypt?","seconds":30,"points":1000,"note":"Exodus 12–14","options":[{"id":"a","text":"David","match":""},{"id":"b","text":"Elijah","match":""},{"id":"c","text":"Moses","match":""},{"id":"d","text":"Isaiah","match":""}],"key":["c"]},{"kind":"Multiple choice","text":"What did David use against Goliath?","seconds":30,"points":1000,"note":"1 Samuel 17:40–50","options":[{"id":"a","text":"A bow and arrow","match":""},{"id":"b","text":"A spear","match":""},{"id":"c","text":"A shield","match":""},{"id":"d","text":"A sling and a stone","match":""}],"key":["d"]},{"kind":"Multiple choice","text":"Who was swallowed by a great fish?","seconds":30,"points":1000,"note":"Jonah 1:17","options":[{"id":"a","text":"Jonah","match":""},{"id":"b","text":"Peter","match":""},{"id":"c","text":"Paul","match":""},{"id":"d","text":"Daniel","match":""}],"key":["a"]},{"kind":"Multiple choice","text":"What did Daniel survive in the lions' den?","seconds":30,"points":1000,"note":"Daniel 6:16–23","options":[{"id":"a","text":"A flood","match":""},{"id":"b","text":"An attack by lions","match":""},{"id":"c","text":"A shipwreck","match":""},{"id":"d","text":"A fiery furnace","match":""}],"key":["b"]},{"kind":"Multiple choice","text":"Who led the people across the Jordan into the promised land?","seconds":30,"points":1000,"note":"Joshua 3","options":[{"id":"a","text":"Moses","match":""},{"id":"b","text":"Aaron","match":""},{"id":"c","text":"Joshua","match":""},{"id":"d","text":"Isaiah","match":""}],"key":["c"]},{"kind":"Multiple choice","text":"Who asked her people to fast before she approached the king?","seconds":30,"points":1000,"note":"Esther 4:15–16","options":[{"id":"a","text":"Ruth","match":""},{"id":"b","text":"Deborah","match":""},{"id":"c","text":"Hannah","match":""},{"id":"d","text":"Esther","match":""}],"key":["d"]},{"kind":"Multiple choice","text":"Where was Jesus born?","seconds":30,"points":1000,"note":"Matthew 2:1","options":[{"id":"a","text":"Bethlehem","match":""},{"id":"b","text":"Nazareth","match":""},{"id":"c","text":"Jericho","match":""},{"id":"d","text":"Capernaum","match":""}],"key":["a"]},{"kind":"Multiple choice","text":"Who baptized Jesus in the Jordan?","seconds":30,"points":1000,"note":"Matthew 3:13–17","options":[{"id":"a","text":"Peter","match":""},{"id":"b","text":"John the Baptist","match":""},{"id":"c","text":"James","match":""},{"id":"d","text":"Philip","match":""}],"key":["b"]},{"kind":"Multiple choice","text":"What did Jesus compare His disciples to in Matthew 5?","seconds":30,"points":1000,"note":"Matthew 5:13–16","options":[{"id":"a","text":"Birds and fish","match":""},{"id":"b","text":"Cedars and vines","match":""},{"id":"c","text":"Salt and light","match":""},{"id":"d","text":"Gold and silver","match":""}],"key":["c"]},{"kind":"Multiple choice","text":"Who climbed a tree to see Jesus?","seconds":30,"points":1000,"note":"Luke 19:1–6","options":[{"id":"a","text":"Nicodemus","match":""},{"id":"b","text":"Matthew","match":""},{"id":"c","text":"Thomas","match":""},{"id":"d","text":"Zacchaeus","match":""}],"key":["d"]},{"kind":"Multiple choice","text":"What did Jesus calm while sailing with His disciples?","seconds":30,"points":1000,"note":"Mark 4:35–41","options":[{"id":"a","text":"A storm","match":""},{"id":"b","text":"An earthquake","match":""},{"id":"c","text":"A fire","match":""},{"id":"d","text":"A drought","match":""}],"key":["a"]},{"kind":"Multiple choice","text":"What did Jesus use to feed the five thousand?","seconds":30,"points":1000,"note":"John 6:5–13","options":[{"id":"a","text":"Dates and olives","match":""},{"id":"b","text":"Loaves and fish","match":""},{"id":"c","text":"Grapes and figs","match":""},{"id":"d","text":"Manna and quail","match":""}],"key":["b"]},{"kind":"Multiple choice","text":"Who encountered a light on the road to Damascus?","seconds":30,"points":1000,"note":"Acts 9:1–6","options":[{"id":"a","text":"Barnabas","match":""},{"id":"b","text":"Timothy","match":""},{"id":"c","text":"Saul","match":""},{"id":"d","text":"Luke","match":""}],"key":["c"]},{"kind":"Multiple choice","text":"What did Lehi see bearing desirable fruit?","seconds":30,"points":1000,"note":"1 Nephi 8:10–12","options":[{"id":"a","text":"A vineyard","match":""},{"id":"b","text":"A field of wheat","match":""},{"id":"c","text":"A palm grove","match":""},{"id":"d","text":"A tree","match":""}],"key":["d"]},{"kind":"Multiple choice","text":"What guided people toward the tree in Lehi's vision?","seconds":30,"points":1000,"note":"1 Nephi 8:19–20","options":[{"id":"a","text":"An iron rod","match":""},{"id":"b","text":"A river","match":""},{"id":"c","text":"A stone wall","match":""},{"id":"d","text":"A wooden bridge","match":""}],"key":["a"]},{"kind":"Multiple choice","text":"What did Alma compare the word of God to?","seconds":30,"points":1000,"note":"Alma 32:28","options":[{"id":"a","text":"A river","match":""},{"id":"b","text":"A seed","match":""},{"id":"c","text":"A sword","match":""},{"id":"d","text":"A mountain","match":""}],"key":["b"]},{"kind":"Multiple choice","text":"Who tended King Lamoni's flocks?","seconds":30,"points":1000,"note":"Alma 17:25","options":[{"id":"a","text":"Alma","match":""},{"id":"b","text":"Nephi","match":""},{"id":"c","text":"Ammon","match":""},{"id":"d","text":"Moroni","match":""}],"key":["c"]},{"kind":"Multiple choice","text":"Who led the young soldiers described in Alma 56?","seconds":30,"points":1000,"note":"Alma 56:3–10","options":[{"id":"a","text":"Mormon","match":""},{"id":"b","text":"Abinadi","match":""},{"id":"c","text":"Amulek","match":""},{"id":"d","text":"Helaman","match":""}],"key":["d"]}]$questions$::jsonb;
begin
 if uid is null or student_identity_private.current_user_id() is distinct from uid then
  raise exception 'Sign in to host a shared demo';
 end if;
 if teams is null or teams not in (0,2) then raise exception 'Choose individual or two teams';end if;
 -- Serialize creations per account to enforce a bounded demo-room rate.
 perform pg_advisory_xact_lock(hashtextextended(uid::text, 42017));
 if (select count(*) from public.desk_games g where g.owner=uid and
   g.quiz->>'bingoDemo'='true' and g.created>clock_timestamp()-interval '10 minutes')>=5 then
  raise exception 'Too many demo rooms. Try again in ten minutes';
 end if;
 loop
  room_code:=(1000000+floor(random()*9000000))::int::text;
  insert into public.desk_games(code,owner,quiz,roster,guest_room)
  values(room_code,uid,jsonb_build_object('id',gen_random_uuid(),'title','Scripture Bingo · Demo',
   'questions',questions,'speed',true,'bonus',false,'shuffle',false,'mix',false,
   'teamCount',teams,'bingo',true,'bingoDemo',true,'bingoCasual',false),
   jsonb_build_object('id',gen_random_uuid(),'name','Demo guests','students','[]'::jsonb),true)
  on conflict do nothing;
  exit when found;
 end loop;
 insert into classroom_private.bingo_rooms(code,team_count) values(room_code,teams);
 if teams>0 then
  for n in 0..teams-1 loop
   loop
    v_card:=classroom_private.bingo_card();
    exit when not exists(select from classroom_private.bingo_teams t where t.code=room_code and t.card=v_card);
   end loop;
   insert into classroom_private.bingo_teams(code,team,card) values(room_code,n,v_card);
  end loop;
 end if;
 return room_code;
end $fn$;
revoke all on function classroom_private.host_bingo_demo(integer) from public,anon,authenticated;
grant execute on function classroom_private.host_bingo_demo(integer) to authenticated;
-- Expose only an invoker wrapper; privileged writes stay in the private schema.
create function public.host_bingo_demo(teams integer default 0) returns text
language sql security invoker set search_path='' as $$
 select classroom_private.host_bingo_demo(teams)
$$;
revoke all on function public.host_bingo_demo(integer) from public,anon,authenticated;
grant execute on function public.host_bingo_demo(integer) to authenticated;
commit;
