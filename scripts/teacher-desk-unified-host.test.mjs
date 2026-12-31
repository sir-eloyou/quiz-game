import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("Teacher Desk unified hosting and Bingo lobby",async()=>{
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
 create table public.desk_docs(owner uuid,id uuid,kind text,data jsonb,primary key(owner,id));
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
 await db.exec(await readFile(new URL("../supabase/migrations/20270113120000_teacher_desk_unified_host.sql",import.meta.url),"utf8"));
 await q("select set_config('test.uid',$1,false)",[host]);
 const quizId="44444444-4444-4444-8444-444444444444",classId="55555555-5555-4555-8555-555555555555";
 const question={kind:"Multiple choice",text:"Which answer?",seconds:30,points:1000,note:"",options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"]};
 const quiz={id:quizId,title:"Owned quiz",questions:[question],shuffle:false,mix:false};
 await q("insert into public.desk_docs values($1,$2,'quiz',$3),($1,$4,'class',$5)",[host,quizId,JSON.stringify(quiz),classId,JSON.stringify({id:classId,name:"Class",students:[{id:"s1",name:"Student"}]})]);
 const args={source:"desk",quizId,sourceQuiz:quiz,prepared:[{...question,key:["b"]}],mode:"bingo",teams:0,bingoTeams:0,classId:null};
 const call=(op,a)=>one("select public.classroom($1,$2::jsonb)",[op,JSON.stringify(a)]);
 const code=await call("host_unified",args);
 const room=await one("select quiz from public.desk_games where code=$1",[code]);
 assert.equal(room.bingo,true);assert.deepEqual(room.questions[0].key,["a"]);
 assert.equal(await one("select guest_room from public.desk_games where code=$1",[code]),true);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_rooms where code=$1",[code]),1);
 const token=await call("join",{code,name:"Synthetic player"});
 assert.equal((await call("state",{code,token})).bingo.seat.cards.length,2);
 await call("advance",{code});
 await call("answer",{code,token,idx:0,answer:["a"]});
 await call("advance",{code});
 const teamCode=await call("host_unified",{...args,classId,teams:2,bingoTeams:2});
 assert.equal(await one("select guest_room from public.desk_games where code=$1",[teamCode]),false);
 assert.equal(await one("select team_count from classroom_private.bingo_rooms where code=$1",[teamCode]),2);
 const classic=await call("host_unified",{...args,mode:"racing"});
 assert.equal(await one("select quiz->>'racing' from public.desk_games where code=$1",[classic]),"true");
 await assert.rejects(()=>call("host_unified",{...args,sourceQuiz:{...quiz,title:"Changed"}}),/unavailable or changed/);
 await q("select set_config('test.uid',$1,false)",[student]);
 await assert.rejects(()=>call("host_unified",args),/unavailable or changed/);
 await q("select set_config('test.uid','',false)");
 await assert.rejects(()=>call("host_unified",args),/Sign in/);
 console.log("PASS Teacher Desk Bingo guest/class/team lobbies, card joins, canonical answer keys, racing, ownership and stale quiz rejection");
 }finally{await db.close()}
});
