import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync,readdirSync,writeFileSync,mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const db=new PGlite({extensions:{pgcrypto}});
const teacher=crypto.randomUUID(), outsider=crypto.randomUUID();
const report=[];
await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated; create table auth.users(id uuid primary key); insert into auth.users values('${teacher}'),('${outsider}'); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$; grant usage on schema auth to authenticated; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$; create publication supabase_realtime;`);
const dir="supabase/migrations";
for(const name of readdirSync(dir).filter(n=>n.endsWith(".sql")).sort())await db.exec(readFileSync(dir+"/"+name,"utf8"));
const as=uid=>db.exec(`set role ${uid?"authenticated":"anon"}; set test.uid='${uid}'`);
const rpc=async (op,args)=>(await db.query("select classroom($1,$2) as data",[op,JSON.stringify(args)])).rows[0].data;
const pin="024579";
const questions=Array.from({length:2},(_,i)=>({kind:"Multiple choice",text:"Synthetic question "+i,seconds:90,points:1000,options:["a","b","c","d"].map(id=>({id,text:id,match:""})),note:"secret fixture explanation",key:["a"]}));
try {
for(const mode of ["classic","racing","boss","tug"]){
 const classId=crypto.randomUUID(), id=crypto.randomUUID();
 const students=Array.from({length:50},(_,n)=>({id:String(n+1).padStart(4,"0"),name:"QA-"+mode+"-"+n}));
 await as(teacher);
 await rpc("roster",{id:classId,name:"Disposable "+mode,students,pins:[]});
 await db.exec("reset role");
 for(const s of students)await db.query("insert into desk_pins(owner,class_id,student,hash) values($1,$2,$3,extensions.crypt($4,extensions.gen_salt('bf',4)))",[teacher,classId,s.id,pin]);
 await as(teacher);
 const quiz={id,title:"Fixture "+mode,subject:"QA",grade:"6",quarter:"1",speed:false,bonus:false,shuffle:false,mix:false,questions};
 await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[id,JSON.stringify(quiz)]);
 const code=await rpc("host",{classId,quiz});
 await as(outsider);await assert.rejects(rpc("state",{code}));assert.equal((await db.query("select * from desk_games where code=$1",[code])).rows.length,0);
 await as("");
 const look={characterId:"ot-deborah",color:"blue",item:"none"};
 const args=students.map(s=>({code,name:s.name,student:s.id,pin,look}));
 assert.ok((await rpc("join",{...args[0],pin:"999999"})).error);
 const tokens=await Promise.all(args.map(a=>rpc("join",a)));
 assert.equal(new Set(tokens).size,50);assert.ok(tokens.every(t=>typeof t==="string"&&t.length>10));
 assert.equal(await rpc("join",args[0]),tokens[0],"reconnect token stable");
 const seats=tokens.map(token=>({code,token}));
 await assert.rejects(rpc("advance",{...seats[0],phase:"lobby",idx:-1}));
 await as(teacher);
 if(mode==="racing")await rpc("racing",{code,count:1});
 if(mode==="boss")await rpc("arena",{code,count:2});
 if(mode==="tug")await rpc("arena",{code,count:3});
 const lobby=await rpc("state",{code});assert.equal(lobby.board.length,50);
 if(mode==="tug"){assert.equal(lobby.board.filter(p=>p.team===0).length,25);assert.equal(lobby.board.filter(p=>p.team===1).length,25);}
 await rpc("advance",{code,phase:"lobby",idx:-1}); 
 for(let idx=0;idx<questions.length;idx++){
   await as("");
   let current=await rpc("state",seats[0]);
   assert.ok(!current.q.key&&!JSON.stringify(current).includes("secret fixture explanation"));
   assert.ok(current.board.every(p=>!p.student));
   if(mode==="racing"&&idx===0){await rpc("power",{...seats[0],idx,power:"double"});await assert.rejects(rpc("power",{...seats[0],idx,power:"hint"}))}
   if(mode==="racing"&&idx===1)await assert.rejects(rpc("power",{...seats[0],idx,power:"double"}));
   const correct=n=>idx===0||n<25;
   await Promise.all(seats.flatMap((seat,n)=>[rpc("answer",{...seat,idx,answer:[correct(n)?"a":"b"]}),rpc("answer",{...seat,idx,answer:[correct(n)?"a":"b"]})]));
   assert.equal((await rpc("state",seats[0])).board.find(p=>p.id===current.mine)?.last??null,null);
   await as(teacher);await rpc("advance",{code,phase:"open",idx});
   const reveal=await rpc("state",{code});
   assert.equal(reveal.board.filter(p=>p.last?.correct===true).length,idx===0?50:25);
   await rpc("advance",{code,phase:"reveal",idx});
 }
 const final=await rpc("state",{code});assert.equal(final.phase,"finished");assert.equal(final.board.length,50);
 const saved=(await db.query("select players from desk_games where code=$1",[code])).rows[0].players;
 assert.equal(saved.length,50);assert.ok(saved.every(p=>Object.keys(p.answers).length===2));
 for(const [n,s] of students.entries()){
   const player=saved.find(p=>p.student===s.id);assert.ok(player,"leading-zero student ID retained");
   assert.equal(player.score,(n<25?2000:1000)+(mode==="racing"&&n===0?1000:0));
 }
 const hits=saved.reduce((n,p)=>n+Object.values(p.answers).filter(a=>a.correct).length,0);assert.equal(hits,75);
 if(mode==="boss")assert.ok(hits>=Math.ceil(50*questions.length*.6));
 if(mode==="tug"){const rates=[0,1].map(i=>final.board.filter(p=>p.team===i).reduce((n,p)=>n+(p.hits??0),0)/25);assert.ok(rates.every(r=>r>=1&&r<=2));assert.equal(rates[0]+rates[1],3);}
 await as("");const profile=(await rpc("state",seats[0])).profile;assert.ok(profile.xp>0&&profile.coins>0);
 const personal=await rpc("progress",{code,student:students[0].id,pin});assert.equal(personal.history.length,1);assert.equal(personal.history[0].correct,2);assert.ok(!JSON.stringify(personal).includes(students[1].name));
 assert.ok((await rpc("progress",{code,student:students[0].id,pin:"999999"})).error);
 await as(teacher);await assert.rejects(rpc("advance",{code,phase:"reveal",idx:1}));
 await as("");assert.deepEqual((await rpc("state",seats[0])).profile,profile);
 report.push({mode,students:50,uniqueTokens:50,submitted:200,uniqueAnswers:100,correct:hits,profile:"xp/coins persisted; duplicate finish rejected",result:"pass"});
 console.log("PASS 50-seat "+mode,JSON.stringify(report.at(-1)));
}

// Legacy six-digit Classic guest flow: SQL functions with two new nicknamed guests.
await as(teacher);
const classicQuiz=crypto.randomUUID(), questionIds=[crypto.randomUUID(),crypto.randomUUID()];
await db.query("insert into quizzes(id,title) values($1,'Private guest QA')",[classicQuiz]);
for(const [i,qid] of questionIds.entries()){
 await db.query("insert into questions(id,quiz_id,text,time_limit,position) values($1,$2,$3,20,$4)",[qid,classicQuiz,"Guest QA "+i,i+1]);
 await db.query("insert into options(question_id,text,is_correct,position) values($1,'Right',true,1),($1,'Wrong',false,2)",[qid]);
}
const call=async (sql,args)=>(await db.query(sql,args)).rows[0].data;
await as(outsider);await assert.rejects(call("select create_game($1) data",[classicQuiz]));
await as(teacher);const game=await call("select create_game($1) data",[classicQuiz]);assert.ok(/^[0-9]{6}$/.test(game.join_code));
await as("");await assert.rejects(call("select join_game($1,$2,$3,$4,$5) data",["bad","A","fox","orange","none"]));
const guests=await Promise.all(["QA Guest One","QA Guest Two"].map(n=>call("select join_game($1,$2,$3,$4,$5) data",[game.join_code,n,"nt-matthew","blue","none"])));
assert.notEqual(guests[0].player_id,guests[1].player_id);
await assert.rejects(call("select start_game($1) data",[game.game_id]));
await as(teacher);await call("select start_game($1) data",[game.game_id]);
await as("");await assert.rejects(call("select join_game($1,$2,$3,$4,$5) data",[game.join_code,"Late QA","fox","orange","none"]));
let open=await call("select get_current_question($1,$2) data",[game.game_id,guests[0].player_id]);assert.equal(open.correct_index,null);assert.equal(open.scoreboard,null);
const answer=async(guest,qid,choice)=>call("select submit_answer($1,$2,$3) data",[guest.player_id,qid,choice]);
const scored=await answer(guests[0],questionIds[0],0);assert.ok(scored.points>=1000&&scored.points<=1500);assert.equal((await answer(guests[1],questionIds[0],1)).points,0);await assert.rejects(answer(guests[0],questionIds[0],0));
open=await call("select get_current_question($1,$2) data",[game.game_id,guests[0].player_id]);assert.equal(open.you.answered,true);assert.equal(open.correct_index,null);
await as(teacher);await call("select advance_question($1) data",[game.game_id]);
await as("");await assert.rejects(answer(guests[0],questionIds[0],0));await answer(guests[0],questionIds[1],0);await answer(guests[1],questionIds[1],0);
await as(teacher);await call("select advance_question($1) data",[game.game_id]);const guestFinal=await call("select get_current_question($1,$2) data",[game.game_id,guests[0].player_id]);assert.equal(guestFinal.status,"finished");assert.equal(guestFinal.scoreboard.length,2);assert.equal(guestFinal.scoreboard[0].id,guests[0].player_id);
report.push({mode:"legacy guest classic",students:2,uniqueAnswers:4,result:"pass"});console.log("PASS legacy Classic host creation, guest join, score, duplicate/stale rejection and podium");
} finally{await db.close();mkdirSync("qa-results",{recursive:true});writeFileSync("qa-results/fifty-seat-report.json",JSON.stringify(report,null,2));}
