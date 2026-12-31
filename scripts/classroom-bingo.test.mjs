import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("Bingo cards, private draws, duplicate protection and ungraded overtime",async()=>{
 const db=new PGlite(),host="11111111-1111-4111-8111-111111111111",student="22222222-2222-4222-8222-222222222222";
 const q=async(s,a=[]) => (await db.query(s,a)).rows;
 const one=async(s,a=[])=>Object.values((await q(s,a))[0])[0];
 try{
 await db.exec(`
 create role anon;create role authenticated;create schema auth;create schema classroom_private;create schema student_identity_private;create schema quest_private;create schema quest_rewards_private;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function student_identity_private.current_user_id() returns uuid language sql stable as $$select auth.uid()$$;
 create table quest_rewards_private.wallets(user_id uuid primary key,coins int not null default 0,updated_at timestamptz default now());
 create table quest_rewards_private.quiz_awards(user_id uuid,source_owner uuid,source_quiz uuid,earned_count bigint,last_earned_at timestamptz,primary key(user_id,source_owner,source_quiz));
 create table quest_rewards_private.results(user_id uuid,earned_day date,status text,settled_at timestamptz);
 create table quest_private.editions(code uuid default gen_random_uuid(),owner uuid,quiz_id uuid,title text default 'Public test',access text,questions jsonb,expires timestamptz,created timestamptz default now());
 create function classroom_private.student_progress(args jsonb) returns jsonb language sql as $$select '{"progress":true}'::jsonb$$;
 create function quest_rewards_private.settle(kind text,match uuid) returns void language plpgsql as $$
 declare r record;earned int;day date;last_earned timestamptz;
 begin
 perform 1 from quest_rewards_private.quiz_awards;
 select count(*) into earned from quest_rewards_private.results x where x.user_id=r.uid and x.earned_day=day and x.status='earned';
 select max(x.settled_at) into last_earned from quest_rewards_private.results x where x.user_id=r.uid and x.status='earned';
 end$$;
 create table public.desk_pins(owner uuid,class_id uuid,student text,coins int not null default 0);
 create table public.desk_games(code text primary key,owner uuid,created timestamptz default now(),quiz jsonb,players jsonb default '[]',phase text default 'lobby',idx int default -1,archived boolean default false,guest_room boolean default false,roster jsonb default '{}');
 create function public.desk_correct(q jsonb,a jsonb) returns boolean language sql immutable as $$select a=q->'key'$$;
 create function classroom_private.run(op text,args jsonb) returns jsonb language plpgsql as $$
 declare g public.desk_games; p jsonb; tok text; id uuid; i int; qs jsonb:='[{"kind":"Multiple choice","text":"Q1","seconds":30,"options":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"key":["a"]},{"kind":"Multiple choice","text":"Q2","seconds":30,"options":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"key":["a"]}]';
 begin
 if op='host_unified' then insert into public.desk_games(code,owner,quiz,guest_room,roster) values(case when args->>'quizId'='casual' then '7654321' when args->>'quizId'='team' then '2345678' else '1234567' end,auth.uid(),jsonb_build_object('id','44444444-4444-4444-8444-444444444444','title','Test','questions',qs,'teamCount',coalesce((args->>'teams')::int,0)),coalesce(args->>'classId','')='',jsonb_build_object('id','55555555-5555-4555-8555-555555555555')) returning * into g;return to_jsonb(g.code);end if;
 select * into g from public.desk_games where code=args->>'code' for update;
 if not found then raise exception 'Room not found';end if;
 tok:=args->>'token';
 if op='join' then
  tok:=gen_random_uuid()::text;id:=gen_random_uuid();
  p:=jsonb_build_object('id',id,'token',tok,'name',args->>'name','student',args->>'name','answers','{}'::jsonb);
  if coalesce((g.quiz->>'teamCount')::int,0)>0 then p:=p||jsonb_build_object('team',jsonb_array_length(g.players)%(g.quiz->>'teamCount')::int);end if;
  update public.desk_games set players=players||jsonb_build_array(p) where code=g.code;return to_jsonb(tok);
 end if;
 select value into p from jsonb_array_elements(g.players) where value->>'token'=tok;
 if op='advance' then
  if auth.uid() is distinct from g.owner or tok is not null then raise exception 'Host required';end if;
  if g.phase='finished' then raise exception 'Refresh the session';end if;
  if g.phase='lobby' then g.phase:='open';g.idx:=0;
  elsif g.phase='open' then g.phase:='reveal';
  elsif g.idx+1<jsonb_array_length(g.quiz->'questions') then g.phase:='open';g.idx:=g.idx+1;
  else g.phase:='finished';end if;
  update public.desk_games set phase=g.phase,idx=g.idx where code=g.code;return 'true';
 end if;
 if op='answer' then
  if p is null or g.phase<>'open' or (args->>'idx')::int<>g.idx then raise exception 'Closed';end if;
  if not (p->'answers' ? g.idx::text) then
   p:=jsonb_set(p,array['answers',g.idx::text],jsonb_build_object('correct',public.desk_correct(g.quiz->'questions'->g.idx,args->'answer')));
   update public.desk_games set players=(select jsonb_agg(case when value->>'token'=tok then p else value end) from jsonb_array_elements(g.players)) where code=g.code;
  end if;return 'true';
 end if;
 if op='state' then
  if p is null and auth.uid() is distinct from g.owner then raise exception 'Denied';end if;
  return jsonb_build_object('host',p is null,'mine',p->>'id','phase',g.phase,'idx',g.idx,'total',2,
    'q',(g.quiz->'questions'->greatest(g.idx,0))-'key','board',coalesce((select jsonb_agg(jsonb_build_object('id',v->>'id','name',v->>'name','score',0)) from jsonb_array_elements(g.players) v),'[]'));
 end if;
 return 'true';
 end$$;
 create function public.classroom(op text,args jsonb) returns jsonb language sql as $$select classroom_private.run(op,args)$$;
 create table quest_private.room_screens(ticket uuid primary key,expires timestamptz,room text,viewer_owner uuid,show_question boolean);
 create function public.room_watch_action(ticket_id uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('mode','Classic','phase',g.phase,'round',g.idx+1,'total',2,'left',0,'players','[]'::jsonb)
 from quest_private.room_screens s join public.desk_games g on g.code=s.room and g.owner=s.viewer_owner
 where s.ticket=ticket_id and s.expires>now() and not g.archived $$;
 `);
 await db.exec(await readFile(new URL("../supabase/review/classroom_bingo.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/classroom_bingo_tv.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/bingo_proximity.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/bingo_spotlight.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/bingo_spotlight_first_reveal.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/bingo_progress_and_draw.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/bingo_shared_draw.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../supabase/review/bingo_multi_device_demo.sql",import.meta.url),"utf8"));
 await q("select set_config('test.uid',$1,false)",[host]);
 const code=await one("select public.classroom('host_unified',$1::jsonb)",[JSON.stringify({mode:"bingo",teams:0,quizId:"x"})]);
 await q("update classroom_private.bingo_rooms set shared_draws=false where code=$1",[code]);
 assert.equal(code,"1234567");
 const tok=await one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code,name:"Learner"})]);
 const state=async token=>one("select public.classroom('state',$1::jsonb)",[JSON.stringify({code,token})]);
 const ticket="33333333-3333-4333-8333-333333333333";
 await q("insert into quest_private.room_screens values($1,now()+interval '1 hour',$2,$3,true)",[ticket,code,host]);
 const tv=async()=>one("select public.room_watch_bingo($1::uuid)",[ticket]);
 let s=await state(tok);assert.equal(s.bingo.seat.cards.length,2);assert.notDeepEqual(s.bingo.seat.cards[0],s.bingo.seat.cards[1]);const fixed=structuredClone(s.bingo.seat.cards);for(const card of s.bingo.seat.cards){assert.equal(card.length,25);assert.equal(new Set(card).size,25);}
 assert.ok(s.bingo.seat.cards.flat().every((n,i)=>n>=Math.floor(i%5)*15+1&&n<=(i%5+1)*15));
 assert.equal((await state(null)).bingo.seat,null);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code})]);
 const answer=async (idx,v)=>one("select public.classroom('answer',$1::jsonb)",[JSON.stringify({code,token:tok,idx,answer:[v]})]);
 await answer(0,"b");assert.equal((await state(tok)).bingo.seat.drawn.length,0);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code})]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code})]);
 await answer(1,"a");await answer(1,"a");
 let feed=await tv();assert.equal(feed.mode,"Scripture Bingo");assert.equal(feed.action.draws,0);assert.equal(feed.action.winners,0);
 assert.equal(feed.action.card,undefined);
 s=await state(tok);assert.equal(s.bingo.seat.drawn.length,1);assert.ok(s.bingo.seat.lastDraw>=1&&s.bingo.seat.lastDraw<=75);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code})]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code})]);
 assert.equal((await state(tok)).phase,"finished");
 assert.equal((await tv()).action.draws,1);
 await one("select public.classroom('bingo_ot_start',$1::jsonb)",[JSON.stringify({code})]);
 s=await state(tok);assert.equal(s.bingo.overtime,true);assert.equal(s.phase,"open");assert.equal(s.q.key,undefined);
 await answer(0,"a");s=await state(tok);assert.equal(s.bingo.seat.drawn.length,2);assert.deepEqual(s.bingo.seat.cards,fixed);assert.equal(s.bingo.seat.drawn[0]===s.bingo.seat.drawn[1],false);
 assert.equal(s.board[0].score,0);
 await q("select set_config('test.uid',$1,false)",[student]);
 await assert.rejects(()=>one("select public.classroom('bingo_ot_finish',$1::jsonb)",[JSON.stringify({code})]),/Host required/);
 await q("select set_config('test.uid',$1,false)",[host]);
 await one("select public.classroom('bingo_ot_finish',$1::jsonb)",[JSON.stringify({code})]);
 assert.equal((await state(tok)).bingo.overtime,false);
 assert.equal((await state(tok)).bingo.leaders[0].points,100);
 assert.equal((await state(tok)).bingo.leaders[0].correct,2);
 await assert.rejects(()=>one("select public.classroom('bingo_ot_start',$1::jsonb)",[JSON.stringify({code})]),/Overtime unavailable/);
 // Casual-only, one extra reservation, no charge until start, idempotent settlement.
 await q("select set_config('test.uid',$1,false)",[host]);
 const casual=await one("select public.classroom('host_unified',$1::jsonb)",[JSON.stringify({mode:"bingo",teams:0,quizId:"casual",bingoCasual:true,classId:null})]);
 await q("update classroom_private.bingo_rooms set shared_draws=false where code=$1",[casual]);
 await q("insert into quest_rewards_private.wallets(user_id,coins) values($1,20)",[student]);
 await q("select set_config('test.uid',$1,false)",[student]);
 const ct=await one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:casual,name:"Casual player"})]);
 const call=async(op,extra={})=>one("select public.classroom($1,$2::jsonb)",[op,JSON.stringify({code:casual,token:ct,...extra})]);
 await call("bingo_reserve");await call("bingo_reserve");
 let cs=await call("state");assert.equal(cs.bingo.seat.cards.length,3);const three=structuredClone(cs.bingo.seat.cards);
 assert.equal(cs.bingo.seat.extraStatus,"reserved");
 assert.equal(await one("select coins from quest_rewards_private.wallets where user_id=$1",[student]),20);
 await call("bingo_unreserve");assert.equal((await call("state")).bingo.seat.cards.length,2);
 await call("bingo_reserve");assert.deepEqual((await call("state")).bingo.seat.cards,three);
 await q("select set_config('test.uid',$1,false)",[host]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:casual})]);
 assert.equal(await one("select coins from quest_rewards_private.wallets where user_id=$1",[student]),15);
 await assert.rejects(()=>call("bingo_reserve"),/Casual lobby/);
 await q("select set_config('test.uid',$1,false)",[student]);
 cs=await call("state");assert.equal(cs.bingo.seat.extraStatus,"purchased");assert.deepEqual(cs.bingo.seat.cards,three);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_purchases"),1);
 // A signed-in public-edition winner receives the bonus only on finish,
 // subject to the shared lifetime ledger; the card purchase is separate.
 await q("insert into auth.users(id,email_confirmed_at) values($1,now())",[student]);
 await q("insert into quest_private.editions(owner,quiz_id,access,questions) select $1,'66666666-6666-4666-8666-666666666666','public',quiz->'questions' from public.desk_games where code=$2",[host,casual]);
 await q("update classroom_private.bingo_seats set drawn=array(select n from generate_series(1,75) n where n<>card[1]) where code=$1",[casual]);
 await call("answer",{idx:0,answer:["a"]});
 assert.equal(await one("select coins from quest_rewards_private.wallets where user_id=$1",[student]),15);
 await q("select set_config('test.uid',$1,false)",[host]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:casual})]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:casual,phase:"reveal",idx:0})]);
 assert.equal(await one("select coins from quest_rewards_private.wallets where user_id=$1",[student]),15);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_bonuses where kind='public'"),0);
 assert.match(await one("select pg_get_functiondef('quest_rewards_private.settle(text,uuid)'::regprocedure)"),/bingo_bonuses/);
 assert.deepEqual(await one("select public.classroom('progress','{}')"),{progress:true});
 // Public-library hosting uses its approved edition, not a guessed classroom quiz ID.
 const edition=await one("select code from quest_private.editions where owner=$1 limit 1",[host]);
 const publicRoom=await one("select public.classroom('host_public_bingo',$1::jsonb)",[JSON.stringify({edition,teams:2})]);
 await q("update classroom_private.bingo_rooms set shared_draws=false where code=$1",[publicRoom]);
 assert.equal(await one("select quiz->>'bingoPublicEdition' from public.desk_games where code=$1",[publicRoom]),edition);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_teams where code=$1",[publicRoom]),2);
 await assert.rejects(()=>one("select public.classroom('host_public_bingo',$1::jsonb)",[JSON.stringify({edition:"77777777-7777-4777-8777-777777777777"})]),/Public quiz unavailable/);
 await q("update quest_private.editions set questions=questions||questions||jsonb_build_array(questions->0) where code=$1",[edition]);
 const soloPublic=await one("select public.classroom('host_public_bingo',$1::jsonb)",[JSON.stringify({edition,teams:0})]);
 await q("update classroom_private.bingo_rooms set shared_draws=false where code=$1",[soloPublic]);
 const other="88888888-8888-4888-8888-888888888888";
 const other2="99999999-9999-4999-8999-999999999999";
 await q("insert into auth.users(id,email_confirmed_at) values($1,now())",[other]);
 await q("insert into auth.users(id,email_confirmed_at) values($1,now())",[other2]);
 await q("select set_config('test.uid',$1,false)",[other]);
 const pt=await one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:soloPublic,name:"Public winner"})]);
 await q("select set_config('test.uid',$1,false)",[other2]);
 const pt2=await one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:soloPublic,name:"Public opponent"})]);
 await q("select set_config('test.uid',$1,false)",[host]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:soloPublic})]);
 for(let i=0;i<5;i++){
  if(i===4)await q("update classroom_private.bingo_seats set drawn=array(select n from generate_series(1,75) n where n<>card[1]) where code=$1 and player=(select (p->>'id')::uuid from public.desk_games g cross join lateral jsonb_array_elements(g.players) p where g.code=$1 and p->>'token'=$2)",[soloPublic,pt]);
  for(const [uid,token] of [[other,pt],[other2,pt2]]){
   await q("select set_config('test.uid',$1,false)",[uid]);
   await one("select public.classroom('answer',$1::jsonb)",[JSON.stringify({code:soloPublic,token,idx:i,answer:["a"]})]);
  }
  await q("select set_config('test.uid',$1,false)",[host]);
  await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:soloPublic})]);
  if(i<4)await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:soloPublic})]);
 }
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:soloPublic,phase:"reveal",idx:4})]);
 assert.equal(await one("select coins from quest_rewards_private.wallets where user_id=$1",[other]),50);
 assert.equal(await one("select source_quiz::text from quest_rewards_private.quiz_awards where user_id=$1",[other]),"66666666-6666-4666-8666-666666666666");
 await q("select set_config('test.uid',$1,false)",[host]);
 // Two teams can win in the same revealed round. Members get their own
 // 50-coin class bonus exactly once, including those who attempted a question.
 const teamCode=await one("select public.classroom('host_unified',$1::jsonb)",[JSON.stringify({
   mode:"bingo",bingoTeams:2,quizId:"team",classId:"55555555-5555-4555-8555-555555555555"})]);
 await q("update classroom_private.bingo_rooms set shared_draws=false where code=$1",[teamCode]);
 const teamTokens=[];
 for(const name of ["A","B","C","D"]){
  await q("insert into public.desk_pins(owner,class_id,student) values($1,'55555555-5555-4555-8555-555555555555',$2)",[host,name]);
  teamTokens.push(await one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:teamCode,name})]));
 }
 const teamCall=async(op,extra={})=>one("select public.classroom($1,$2::jsonb)",[op,JSON.stringify({code:teamCode,...extra})]);
 const teamState=async token=>teamCall("state",{token});
 assert.deepEqual((await teamState(teamTokens[0])).bingo.seat.cards,(await teamState(teamTokens[2])).bingo.seat.cards);
 assert.notDeepEqual((await teamState(teamTokens[0])).bingo.seat.cards,(await teamState(teamTokens[1])).bingo.seat.cards);
 await teamCall("advance");
 for(const [i,t] of teamTokens.entries()) await teamCall("answer",{token:t,idx:0,answer:[i<2?"a":"b"]});
 await q("update classroom_private.bingo_teams set drawn=array(select n from generate_series(1,75) n where n<>card[1]) where code=$1",[teamCode]);
 await teamCall("advance");
 let ts=await teamState(teamTokens[0]);assert.deepEqual(ts.bingo.winners,["Team 1","Team 2"]);
 await teamCall("advance",{phase:"reveal",idx:0});
 ts=await teamState(teamTokens[0]);assert.equal(ts.phase,"finished");assert.equal(ts.bingo.seat.bonusAwarded,true);
 assert.deepEqual((await q("select coins from public.desk_pins order by student")).map(x=>x.coins),[50,50,50,50]);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_bonuses where kind='class'"),4);
 await assert.rejects(()=>teamCall("advance",{phase:"reveal",idx:0}),/Refresh|finished/i).catch(e=>{throw e});
 assert.equal(await one("select classroom_private.bingo_line(array(select generate_series(1,25)),array[1,2,3,4,5])"),true);
 assert.equal(await one("select classroom_private.bingo_line(array(select generate_series(1,25)),array[1,2,3,4])"),false);

 // Shared practice uses actual room seats, but never a real class or public wallet.
 await q("select set_config('test.uid','',false)");
 await assert.rejects(()=>one("select public.host_bingo_demo(0)"),/Sign in/);
 await q("select set_config('test.uid',$1,false)",[host]);
 await assert.rejects(()=>one("select public.host_bingo_demo(3)"),/individual or two teams/);
 const demoCode=await one("select public.host_bingo_demo(2)");
 await q("update classroom_private.bingo_rooms set shared_draws=false where code=$1",[demoCode]);
 const demoQuiz=await one("select quiz from public.desk_games where code=$1",[demoCode]);
 assert.equal(demoQuiz.bingoDemo,true);assert.equal(demoQuiz.bingoCasual,false);
 assert.equal(demoQuiz.questions.length,20);
 assert.ok(demoQuiz.questions.every(q=>q.kind==="Multiple choice"&&q.options.length===4&&q.key.length===1));
 assert.equal(await one("select guest_room from public.desk_games where code=$1",[demoCode]),true);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_teams where code=$1",[demoCode]),2);
 await q("select set_config('test.uid','',false)");
 const joinDemo=async name=>one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:demoCode,name})]);
 const d1=await joinDemo("Phone A"),d2=await joinDemo("Phone B");assert.notEqual(d1,d2);
 await assert.rejects(()=>one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:demoCode})]),/Host required/);
 await q("select set_config('test.uid',$1,false)",[host]);
 await one("select public.classroom('advance',$1::jsonb)",[JSON.stringify({code:demoCode})]);
 const answerDemo=async token=>one("select public.classroom('answer',$1::jsonb)",[JSON.stringify({code:demoCode,token,idx:0,answer:demoQuiz.questions[0].key})]);
 await q("select set_config('test.uid','',false)");
 await answerDemo(d1);await answerDemo(d1);await answerDemo(d2);
 assert.equal(await one("select count(*)::int from public.desk_games g cross join lateral jsonb_array_elements(g.players) p where g.code=$1 and p->'answers' ? '0'",[demoCode]),2);
 await q("update classroom_private.bingo_seats set won_at=now() where code=$1",[demoCode]);
 await q("update public.desk_games set phase='finished' where code=$1",[demoCode]);
 const beforeWallet=await one("select coalesce(sum(coins),0)::int from quest_rewards_private.wallets");
 await one("select classroom_private.bingo_settle_bonus($1)",[demoCode]);
 assert.equal(await one("select coalesce(sum(coins),0)::int from quest_rewards_private.wallets"),beforeWallet);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_bonuses b join classroom_private.bingo_rooms r on r.session_id=b.session_id where r.code=$1",[demoCode]),0);
 await q("insert into quest_private.room_screens values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now()+interval '1 hour',$1,$2,true)",[demoCode,host]);
 const demoTV=await one("select public.room_watch_bingo('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')");
 assert.equal(demoTV.mode,"Scripture Bingo");assert.equal(demoTV.action.card,undefined);
 await q("set role anon");
 await assert.rejects(()=>one("select public.host_bingo_demo(0)"),/permission denied/);
 await q("reset role");

 // New rooms share one draw at reveal, not one draw per correct player.
 const sharedCode="3456789";
 await q("select set_config('test.uid',$1,false)",[host]);
 await q("insert into public.desk_games(code,owner,quiz,roster,guest_room) select $1,owner,quiz,roster,true from public.desk_games where code=$2",[sharedCode,code]);
 await q("insert into classroom_private.bingo_rooms(code,team_count) values($1,0)",[sharedCode]);
 assert.equal(await one("select shared_draws from classroom_private.bingo_rooms where code=$1",[sharedCode]),true);
 const sharedJoin=async name=>one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:sharedCode,name})]);
 const sp1=await sharedJoin("Shared A"),sp2=await sharedJoin("Shared B");
 const sharedCall=async(op,extra={})=>one("select public.classroom($1,$2::jsonb)",[op,JSON.stringify({code:sharedCode,...extra})]);
 await sharedCall("advance");
 await sharedCall("answer",{token:sp1,idx:0,answer:["a"]});
 await sharedCall("answer",{token:sp2,idx:0,answer:["b"]});
 assert.deepEqual((await sharedCall("state",{token:sp1})).bingo.seat.drawn,[]);
 assert.deepEqual((await sharedCall("state",{token:sp2})).bingo.seat.drawn,[]);
 await sharedCall("advance");
 let sa=(await sharedCall("state",{token:sp1})).bingo.seat,sb=(await sharedCall("state",{token:sp2})).bingo.seat;
 assert.equal(sa.drawn.length,1);assert.deepEqual(sa.drawn,sb.drawn);assert.equal(sa.lastDraw,sb.lastDraw);
 await sharedCall("advance");await sharedCall("answer",{token:sp1,idx:1,answer:["b"]});
 await sharedCall("answer",{token:sp2,idx:1,answer:["a"]});await sharedCall("advance");
 sa=(await sharedCall("state",{token:sp1})).bingo.seat;sb=(await sharedCall("state",{token:sp2})).bingo.seat;
 assert.equal(sa.drawn.length,2);assert.deepEqual(sa.drawn,sb.drawn);assert.equal(new Set(sa.drawn).size,2);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_shared_draws where code=$1 and number is not null",[sharedCode]),2);
 await q("insert into quest_private.room_screens values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',now()+interval '1 hour',$1,$2,true)",[sharedCode,host]);
 assert.equal((await one("select public.room_watch_bingo('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')")).action.draws,2);
 // A synthetic 2 and 32 must both be highlighted on the same spotlight card.
 const fixedCard=[1,16,31,46,61,2,17,32,47,62,3,18,33,48,63,4,19,34,49,64,5,20,35,50,65];
 // Keep the room-wide draw ledger consistent with this synthetic seat fixture.
 await q("update classroom_private.bingo_shared_draws set number=null where code=$1",[sharedCode]);
 await q("update classroom_private.bingo_shared_draws set number=case round_id when 'main:0' then 2 when 'main:1' then 32 end where code=$1",[sharedCode]);
 await q("update classroom_private.bingo_seats set card=$2::int[],drawn=array[2,32],draw_log='{\"main:0\":2,\"main:1\":32}',won_at=null where code=$1",[sharedCode,fixedCard]);
 const sharedSpot=await one("select public.bingo_spotlight($1,null)",[sharedCode]);
 assert.deepEqual([...sharedSpot.marked].sort((a,b)=>a-b),[2,32]);
 // Overtime uses the same shared bag and never redraws an earlier number.
 await sharedCall("advance",{phase:"reveal",idx:1});
 assert.equal((await sharedCall("state",{token:sp1})).phase,"finished");
 await sharedCall("bingo_ot_start");
 await sharedCall("answer",{token:sp1,idx:0,answer:["a"]});
 assert.equal((await sharedCall("state",{token:sp2})).bingo.seat.drawn.length,2);
 await sharedCall("advance",{phase:"open",idx:0});
 sa=(await sharedCall("state",{token:sp1})).bingo.seat;sb=(await sharedCall("state",{token:sp2})).bingo.seat;
 assert.equal(sa.drawn.length,3);assert.deepEqual(sa.drawn,sb.drawn);assert.equal(new Set(sa.drawn).size,3);
 // A qualifying team unlocks the same ball for every team.
 const sharedTeam="4567890";
 await q("insert into public.desk_games(code,owner,quiz,roster,guest_room) select $1,owner,quiz||'{\"teamCount\":2}'::jsonb,roster,true from public.desk_games where code=$2",[sharedTeam,code]);
 await q("insert into classroom_private.bingo_rooms(code,team_count) values($1,2)",[sharedTeam]);
 for(const team of [0,1])await q("insert into classroom_private.bingo_teams(code,team,card) values($1,$2,classroom_private.bingo_card())",[sharedTeam,team]);
 const tt=[];for(const name of ["Team A","Team B","Team C","Team D"])
  tt.push(await one("select public.classroom('join',$1::jsonb)",[JSON.stringify({code:sharedTeam,name})]));
 const tc=async(op,extra={})=>one("select public.classroom($1,$2::jsonb)",[op,JSON.stringify({code:sharedTeam,...extra})]);
 await tc("advance");
 for(const [i,token] of tt.entries())await tc("answer",{token,idx:0,answer:[i%2===0?"a":"b"]});
 await tc("advance");
 const t0=(await tc("state",{token:tt[0]})).bingo.seat.drawn,t1=(await tc("state",{token:tt[1]})).bingo.seat.drawn;
 assert.equal(t0.length,1);assert.deepEqual(t0,t1);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_shared_draws where code=$1 and number is not null",[sharedTeam]),1);


 // Proximity is aggregate-only, excludes open-round draws, and requires
 // either the room owner or a valid spectator capability.
 const signal=async(code,ticket)=>one("select public.bingo_signal($1,$2::uuid)",[code,ticket]);
 await q("select set_config('test.uid',$1,false)",[student]);
 assert.equal(await signal(code,null),null); // unrelated user
 await q("select set_config('test.uid',$1,false)",[host]);
 const nearCard=Array.from({length:25},(_,i)=>i+1);
 assert.deepEqual(await one("select classroom_private.bingo_near_columns($1::int[],$2::int[])",[nearCard,[1,2,3,4]]),[5]);
 assert.deepEqual(await one("select classroom_private.bingo_near_columns($1::int[],$2::int[])",[nearCard,[1,2,3,4,5]]),[]);
 assert.deepEqual(await one("select classroom_private.bingo_near_columns($1::int[],$2::int[])",[nearCard,[1,6,11,16]]),[1]);
 assert.deepEqual(await one("select classroom_private.bingo_near_columns($1::int[],$2::int[])",[nearCard,[1,7,13,19]]),[5]);
 assert.equal(await one("select has_function_privilege('anon','classroom_private.bingo_near_columns(integer[],integer[])','execute')"),false);

 await q("update classroom_private.bingo_seats set card=$2::int[],card2=$3::int[],draw_log='{\"main:0\":1,\"main:1\":2,\"main:2\":3,\"main:3\":4,\"main:4\":5}'::jsonb where code=$1",[code,nearCard,nearCard.map(n=>n+30)]);
 await q("update public.desk_games set phase='open',idx=4 where code=$1",[code]);
 let proximity=await signal(code,null);assert.ok(proximity.letters.includes("O"));assert.equal(proximity.near,1);assert.equal(proximity.progress,80);
 assert.equal(proximity.cards,undefined);assert.equal(proximity.names,undefined);
 await q("update public.desk_games set phase='reveal' where code=$1",[code]);
 proximity=await signal(code,null);assert.equal(proximity.near,0);assert.equal(proximity.progress,100);
 await q("select set_config('test.uid','',false)");
 assert.deepEqual(await signal(null,ticket),proximity);
 await q("update quest_private.room_screens set expires=now()-interval '1 second' where ticket=$1",[ticket]);
 assert.equal(await signal(null,ticket),null);
 // Spotlight only returns a game display name, numbers and released marks to the owner
 // or a valid TV ticket. A card two squares from a row is eligible.
 const spot=async(code,ticket)=>one("select public.bingo_spotlight($1,$2::uuid)",[code,ticket]);
 await q("select set_config('test.uid',$1,false)",[host]);
 await q("update public.desk_games set phase='reveal',idx=4 where code=$1",[code]);
 await q("update classroom_private.bingo_rooms set cycle=0,phase='idle' where code=$1",[code]);
 await q("update classroom_private.bingo_seats set draw_log='{}',won_at=null where code=$1",[code]);
 const firstSpot=await spot(code,null);
 assert.equal(firstSpot.away,5);assert.deepEqual(firstSpot.marked,[]);assert.equal(firstSpot.name,"Learner");
 await q("update classroom_private.bingo_seats set draw_log=jsonb_build_object('main:0',card[1],'main:1',card[2],'main:4',card[3]),won_at=null where code=$1",[code]);
 const anonymous=await spot(code,null);
 assert.deepEqual(Object.keys(anonymous).sort(),["away","card","lastDraw","marked","name"]);
 assert.equal(anonymous.lastDraw,anonymous.card[2]);assert.equal(anonymous.away,2);assert.equal(anonymous.card.length,25);assert.equal(anonymous.marked.length,3);
 assert.deepEqual(await spot(code,null),anonymous); // stable across polling
 await q("select set_config('test.uid',$1,false)",[student]);
 assert.equal(await spot(code,null),null);
 await q("update quest_private.room_screens set expires=now()+interval '1 hour' where ticket=$1",[ticket]);
 assert.deepEqual(await spot(null,ticket),anonymous);
 assert.equal(await spot(code,ticket),null);
 await q("update public.desk_games set phase='open' where code=$1",[code]);
 assert.equal(await spot(null,ticket),null); // never disclose an open draw
 await q("update public.desk_games set phase='reveal' where code=$1",[code]);
 await q("update quest_private.room_screens set expires=now()-interval '1 second' where ticket=$1",[ticket]);
 assert.equal(await spot(null,ticket),null);
 assert.equal(await one("select has_function_privilege('anon','classroom_private.bingo_spotlight_gap(integer[],integer[])','execute')"),false);
 assert.equal(await one("select classroom_private.bingo_spotlight_gap($1::int[],$2::int[])",[nearCard,[1,2,3,4,5]]),0);
 await q("select set_config('test.uid',$1,false)",[host]);
 // The spotlight follows the leading line, including a verified full line.
 await db.exec(await readFile(new URL("../supabase/review/bingo_spotlight_leading_line.sql",import.meta.url),"utf8"));
 for(let count=0;count<=5;count++){
  const log=Object.fromEntries(Array.from({length:count},(_,i)=>["main:"+i,i+1]));
  await q("update classroom_private.bingo_seats set card=$2::int[],card2=$3::int[],card3=null,extra_status='none',draw_log=$4::jsonb,won_at=null where code=$1",
   [code,nearCard,nearCard.map(n=>n+30),JSON.stringify(log)]);
  const selected=await spot(code,null);
  if(count===0)assert.equal(selected,null);
  else {assert.equal(selected.away,5-count);assert.equal(selected.marked.length,count);
   assert.equal((await signal(code,null)).progress,count*20);}
 }
 // Winner highlights are final-only, scoped to the owner or a valid TV ticket.
 await db.exec(await readFile(new URL("../supabase/review/bingo_winner_highlights.sql",import.meta.url),"utf8"));
 const highlights=async(code,ticket)=>one("select public.bingo_winner_highlights($1,$2::uuid)",[code,ticket]);
 assert.equal(await highlights(code,null),null); // still in reveal
 await q("update public.desk_games set phase='finished' where code=$1",[code]);
 await q("update classroom_private.bingo_rooms set phase='idle' where code=$1",[code]);
 await q("update classroom_private.bingo_seats set card=$2::int[],card2=$3::int[],card3=null,extra_status='none',draw_log='{\"main:0\":1,\"main:1\":2,\"main:2\":3,\"main:3\":4,\"main:4\":5}'::jsonb,won_at=now() where code=$1",[code,nearCard,nearCard.map(n=>n+30)]);
 await q("insert into classroom_private.bingo_bonuses(session_id,player,source_owner,source_quiz,kind,coins) select r.session_id,s.player,$2::uuid,'44444444-4444-4444-8444-444444444444','class',50 from classroom_private.bingo_rooms r join classroom_private.bingo_seats s on s.code=r.code where r.code=$1 on conflict do nothing",[code,host]);
 const wh=await highlights(code,null);assert.equal(wh.length,1);assert.equal(wh[0].name,"Learner");
 assert.deepEqual(wh[0].card,nearCard);assert.deepEqual(wh[0].marked,[1,2,3,4,5]);assert.equal(wh[0].coins,50);assert.equal(wh[0].xp,null);
 assert.deepEqual(Object.keys(wh[0]).sort(),["card","coins","marked","name","xp"]);
 await q("select set_config('test.uid',$1,false)",[student]);assert.equal(await highlights(code,null),null);
 await q("update quest_private.room_screens set expires=now()+interval '1 hour' where ticket=$1",[ticket]);
 const tvHighlights=await highlights(null,ticket);
 assert.equal(tvHighlights[0].name,"Player 1");
 assert.deepEqual({...tvHighlights[0],name:wh[0].name},wh[0]);
 await q("update quest_private.room_screens set expires=now()-interval '1 second' where ticket=$1",[ticket]);
 assert.equal(await highlights(null,ticket),null);
 await q("select set_config('test.uid',$1,false)",[host]);
 assert.equal(await one("select has_table_privilege('anon','classroom_private.bingo_bonuses','select')"),false);
 // A winning team yields each member once, with the shared winning card.
 await q("update public.desk_games set phase='finished' where code=$1",[sharedTeam]);
 await q("update classroom_private.bingo_rooms set phase='idle' where code=$1",[sharedTeam]);
 await q("update classroom_private.bingo_teams set card=$2::int[],round_log=$3::jsonb,won_at=now() where code=$1 and team=0",[sharedTeam,nearCard,JSON.stringify({"main:0":1,"main:1":2,"main:2":3,"main:3":4,"main:4":5})]);
 await q("update classroom_private.bingo_seats s set won_at=now() from public.desk_games g,jsonb_array_elements(g.players) p where g.code=s.code and s.code=$1 and s.player::text=p->>'id' and p->>'team'='0'",[sharedTeam]);
 const teamHighlights=await highlights(sharedTeam,null);
 assert.equal(teamHighlights.length,2);assert.ok(teamHighlights.every(w=>w.coins===null&&w.xp===null));
 assert.ok(teamHighlights.every(w=>JSON.stringify(w.card)===JSON.stringify(nearCard)));

 }finally{await db.close()}
});
