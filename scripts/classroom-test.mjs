import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { pgcrypto } });
const teacher = crypto.randomUUID(),
  other = crypto.randomUUID(),
  classId = crypto.randomUUID(),
  id = crypto.randomUUID();
await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated;
create table auth.users(id uuid primary key); insert into auth.users values('${teacher}'),('${other}');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
await db.exec(readFileSync("supabase/migrations/0006_classroom.sql", "utf8"));
await db.exec(
  readFileSync("supabase/migrations/20261224175247_quiz_stage.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/20261224234643_quiz_heroes.sql", "utf8"),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261224235801_quiz_student_progress.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync("supabase/migrations/20261225000437_quiz_teams.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/20261225001630_quiz_ai_quota.sql", "utf8"),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261225001938_quiz_student_cards.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261225065000_quiz_face_presets.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261225130000_quiz_teacher_delete.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync("supabase/migrations/20261226120000_quiz_racing.sql", "utf8"),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261226150000_quiz_progression.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync("supabase/migrations/20261226170000_quiz_arena.sql", "utf8"),
);
// Classic tables are separate. Replay both actual classroom avatar patches
// so the function matches the reviewed pre-Speed-Hunt migration chain.
for (const file of ["20261227130000_quiz_scripture_collection", "20261227140000_quiz_bible_heroes"]) {
  const sql = readFileSync(`supabase/migrations/${file}.sql`, "utf8");
  const patch = sql.slice(sql.lastIndexOf("do $patch$"), sql.lastIndexOf("commit;"));
  assert.match(patch, /classroom_private\.run/);
  await db.exec(patch);
}
await db.exec(readFileSync("supabase/migrations/20261227170000_quiz_auto_next.sql", "utf8"));
await db.exec(readFileSync("supabase/migrations/20261228110000_quiz_show.sql", "utf8"));
await db.exec(readFileSync("supabase/migrations/20261228120000_quiz_challenges.sql","utf8"));
const applyHunt = readFileSync("supabase/migrations/20261229120000_speed_hunt.sql", "utf8");
const revertHunt = readFileSync("scripts/rollback/speed-hunt.sql", "utf8");
const rows = async sql => (await db.query(sql)).rows;
const routine = async () => (await rows(`select pg_get_functiondef(oid) as ddl,
  oid, xmin::text as version, proowner, proacl::text, prosecdef, proconfig
  from pg_proc where oid='classroom_private.run(text,jsonb)'::regprocedure`))[0];
const security = async () => {
  const {ddl, version, ...attributes} = await routine();
  return {
    attributes,
    tables: await rows(`select oid,relacl::text,relrowsecurity,relforcerowsecurity
      from pg_class where relnamespace='public'::regnamespace order by oid`),
    policies: await rows("select * from pg_policies order by schemaname,tablename,policyname"),
  };
};
const history = () => rows("select to_jsonb(g) as game from desk_games g order by code");
const blocked = async (sql, reason) => {
  const before = await routine();
  await assert.rejects(db.exec(sql), reason);
  await db.exec("rollback");
  assert.deepEqual(await routine(),before);
};
const original = await routine();
const permissions = await security();
await db.query(`insert into desk_games(code,owner,quiz,roster,phase,archived,players)
  values ('7654321',$1,'{}','[]','lobby',true,'[{"score":876}]')`,[teacher]);
await blocked(applyHunt, /Unfinished classroom/);
await db.exec("update desk_games set phase='finished' where code='7654321'");
const archived = await history();
const drift = ddl => ddl.replace("declare", "declare\n -- unexpected change");
await db.exec(drift(original.ddl));
await blocked(applyHunt, /Unexpected classroom/);
await db.exec(original.ddl);
await db.exec(applyHunt);
const patched = await routine();
assert.equal(patched.ddl.split("-- phase8:begin-speed-hunt").length,2);
assert.equal(patched.ddl.replace(/-- phase8:begin-speed-hunt[\s\S]*?-- phase8:end-speed-hunt\n   /, ""), original.ddl);
await db.exec(applyHunt);
assert.deepEqual(await routine(),patched); // xmin also unchanged
assert.deepEqual(await history(),archived);
assert.deepEqual(await security(),permissions);
await db.exec(drift(patched.ddl));
await blocked(applyHunt, /Unexpected classroom/);
await blocked(revertHunt, /Unexpected classroom/);
await db.exec(patched.ddl);
console.log("PASS archived lobby rejection, drift rejection both directions, single insertion, repeat unchanged, grants and RLS");

const as = (uid) =>
  db.exec(`set role ${uid ? "authenticated" : "anon"}; set test.uid='${uid}'`);
const rpc = async (op, args) =>
  (
    await db.query("select classroom($1,$2) as data", [
      op,
      JSON.stringify(args),
    ])
  ).rows[0].data;
await as(teacher);
await rpc("roster", {
  id: classId,
  name: "A",
  students: [{ id: "001", name: "Jane" }],
  pins: [{ id: "001", pin: "123456" }],
});
const quiz = {
  id,
  title: "Art",
  bonus: true,
  speed: false,
  questions: [
    "True / false",
    "Multiple select",
    "Type answer",
    "Pin image",
    "Poll",
    "Word cloud",
    "Matching",
    "Puzzle",
    "Image quiz",
    "Multiple choice",
  ].map((kind, i) => ({
    kind,
    seconds: 90,
    points: 1000,
    options: [{ id: "a", match: "hidden" }],
    note: "hidden",
    key: i === 1 ? ["a", "b"] : i === 3 ? ["10", "50"] : ["a"],
  })),
};
await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)", [
  id,
  JSON.stringify(quiz),
]);
// Synthetic Auto Next fixtures: no real classrooms, no sleeps or remote DB.
{
 const {generateBoard}=await import("../src/lib/wordSearch.ts");
 const c=crypto.randomUUID(), roster=Array.from({length:50},(_,i)=>({id:String(i),name:"Trace "+i}));
 await as(teacher);
 await rpc("roster",{id:c,name:"Word grid",students:roster,pins:[]});
 await db.exec("reset role");
 await db.query("insert into desk_pins(owner,class_id,student,hash) select $1,$2,n::text,extensions.crypt('123456',extensions.gen_salt('bf',4)) from generate_series(0,49) n",[teacher,c]);
 await as(teacher);
 const questions=[["MARS"],["GAS","LIQUID","SOLID"]].map(key=>({kind:"Word search",key,grid:generateBoard(key),options:[],text:"Search",note:"private",points:1000,seconds:120}));
 questions.push(...["Speed Hunt","Mystery Word","Word Scramble","Memory Match"].map((kind,i)=>({...questions[i===0?1:0],kind,key:i===0?["GAS","LIQUID","SOLID"]:i===3?["MARS","VENUS"]:["MARS"]})));
 const code=await rpc("host",{classId:c,quiz:{...quiz,bonus:false,questions}});
 await as("");
 const seats=[];
 for(const {id,name} of roster)seats.push({code,token:await rpc("join",{code,name,student:id,pin:"123456",look:{characterId:"fox",color:"red",item:"none"}})});
 for(const [idx,q] of questions.entries()){
 await as(teacher);await rpc("advance",{code,phase:idx?"reveal":"lobby",idx:idx-1});
 await as("");
 if(idx===2){
   await db.exec("reset role");
   await blocked(revertHunt, /Unfinished classroom/);
   await blocked(applyHunt, /Unfinished classroom/);
   await as("");
 }
 for(const [i,seat] of seats.entries()){
 const current=(await rpc("state",seat)).q;
 assert.deepEqual(current.grid,q.grid);
 assert.ok(!current.key&&!current.note);
 await rpc("answer",{...seat,idx,answer:i%2?idx===2?["GAS","GAS"]:["SUN"]:q.key});
 if(idx===2 && i%2) await rpc("answer",{...seat,idx,answer:q.key});
 }
 await as(teacher);await rpc("advance",{code,phase:"open",idx});
 const result=await rpc("state",{code});
 assert.deepEqual(result.q.key,q.key);
 assert.equal(result.board.filter(p=>p.last.correct).length,25);
 assert.equal(result.board.filter(p=>p.score===1000*(idx+1)).length,25);
 assert.equal(result.board.filter(p=>!p.last.correct && p.last.points===(idx===2?333:0)
   && p.score===(idx>=2?333:0)).length,25);
 if(idx===5) console.log("PASS active room blocks both directions, 25 full-answer retries ignored, 333 points once, non-Hunt misses zero");
 }
 await rpc("advance",{code,idx:5,phase:"reveal"});
 await db.exec("reset role");
 const finished = await history();
 assert.equal(finished.length,2);
 await db.exec(revertHunt);
 const restored = await routine();
 assert.equal(restored.ddl, original.ddl);
 await db.exec(revertHunt);
 assert.deepEqual(await routine(),restored);
 assert.deepEqual(await history(),finished);
 assert.deepEqual(await security(),permissions);
 await db.exec(applyHunt);
 assert.equal((await routine()).ddl,patched.ddl);
 assert.deepEqual(await history(),finished);
 assert.deepEqual(await security(),permissions);
 console.log("PASS exact rollback twice and reapply, original function, owner, grants, security, policies and all room data preserved");
 console.log("Learning games passed: 50 seats, partial credit, hidden keys and 300 answers");
}
// Challenge fixtures use isolated students so they cannot alter progression tests.
for(const [count,challenge] of [[1,"remix"],[2,"survival"],[3,"quest"]]){
 await as(teacher);
 const c=crypto.randomUUID();
 const students=["001","002"].map(id=>({id,name:id}));
 await rpc("roster",{id:c,name:"Challenges",students,pins:students.map(({id})=>({id,pin:"123456"}))});
 const question={kind:"Multiple choice",seconds:90,points:1000,options:["a","b","c","d"].map(id=>({id,text:id})),key:["a"]};
 const code=await rpc("host",{classId:c,quiz:{...quiz,speed:true,bonus:false,questions:Array(5).fill(question)}});
 const host=async(op,args={})=>{await as(teacher);return rpc(op,{code,...args})};
 const seats=[];
 await as("");
 for(const {id} of students)seats.push({code,token:await rpc("join",{code,name:id,student:id,pin:"123456",look:{characterId:"fox",color:"red",item:"none"}})});
 await assert.rejects(rpc("challenge",{...seats[0],count}));
 assert.equal((await host("state")).challenge,"standard");
 await host("challenge",{count});
 for(let idx=0;idx<5;idx++){
  await host("advance",{phase:idx?"reveal":"lobby",idx:idx-1});
  await assert.rejects(host("challenge",{count:0}));
  const state=await host("state");
  assert.equal(state.challenge,challenge);
  const bonus=state.roundBonus;
  assert.equal(bonus,(await host("state")).roundBonus);
  if(idx===4)assert.equal(bonus,"final");
  await as("");
  const power=(power,i=0)=>rpc("power",{...seats[i],idx,power});
  const answer=(i,correct)=>rpc("answer",{...seats[i],idx,answer:[correct?"a":"b"]});
  if(idx===0){
   await power("freeze");
   await assert.rejects(power("shield"));
   await power("hint",1);
   assert.equal((await rpc("state",seats[1])).eliminated.length,2);
   assert.ok(!(await rpc("state",seats[0])).eliminated);
  }
  if(idx===4||bonus==="double")await assert.rejects(power("double"));
  if(idx===1&&challenge==="survival")await power("shield",1);
  if(idx===3&&challenge==="quest"){
    await power("shield");
    await host("skip",{idx});
    await as("");assert.equal((await rpc("state",seats[0])).powers.shield,undefined);
    continue;
  }
  await answer(0,challenge!=="survival"||idx>=3);
  if(idx!==1||challenge!=="survival")await answer(1,idx>=2);
  const hidden=await rpc("state",seats[1]);
  assert.equal(hidden.board[0].score,state.board[0].score);
  assert.equal(hidden.board[0].lives,state.board[0].lives);
  assert.equal(hidden.board[0].hits,state.board[0].hits);
  await host("advance",{idx,phase:"open"});
  const {board:[a,b]}=await host("state");
  if(challenge==="remix"){
    if(idx===0){assert.match(bonus,/^mystery(50|100)$/);assert.ok(a.score>=1040)}
    if(idx===1)assert.ok(a.last.points>1900);
    if(idx===2){assert.equal(bonus,"comeback");assert.ok(b.last.points>1200&&a.last.points<=1000)}
  }
  if(challenge==="survival"){
   assert.equal(a.lives,[2,1,0,1,1][idx]);
   if(idx===1)assert.equal(b.lives,2);
   if(idx===3)assert.equal(a.last.points,0);
  }
  if(challenge==="quest")assert.equal(a.hits,Math.min(4,idx+1));
  if(idx===4)assert.ok(a.last.points>1900);
 }
 await host("advance",{idx:4,phase:"reveal"});
 assert.equal((await host("state")).phase,"finished");
}
console.log("Optional remix, survival, quest, freeze, skip refunds and hidden results passed");
for(const [count,delay] of [[1,0],[2,3000],[3,5000]]){
 await as(teacher);
 const c=crypto.randomUUID();
 await rpc("roster",{id:c,name:"Show",students:[{id:"001",name:"Jane"}],pins:[{id:"001",pin:"123456"}]});
 const code=await rpc("host",{classId:c,quiz:{...quiz,questions:[{...quiz.questions[0],kind:"Multiple choice",text:"Read this"}]}});
 await as("");
 const seat={code,token:await rpc("join",{code,name:"Jane",student:"001",pin:"123456",look:{characterId:"fox",color:"red",item:"none"}})};
 await assert.rejects(rpc("presentation",{...seat,count}));
 await rpc("signal",{...seat,count:2});
 await as(teacher);
 const lobby=await rpc("state",{code});
 assert.equal(lobby.board[0].signal,2);
 await rpc("presentation",{code,count});
 await rpc("advance",{code,phase:"lobby",idx:lobby.idx,countdown:true});
 await assert.rejects(rpc("presentation",{code,count:1}));
 await as("");
 if(delay){
  await assert.rejects(rpc("answer",{...seat,idx:0,answer:["a"]}));
  await db.exec("reset role");
  await db.query("update desk_games set started=started-interval '3 seconds' where code=$1",[code]);
  await as("");
  const state=await rpc("state",seat);
  assert.equal(state.preview,"Read this");assert.equal(state.q,null);assert.ok(state.countdown<=delay&&state.countdown>delay-500);
  await db.exec("reset role");
  await db.query("update desk_games set started=clock_timestamp() where code=$1",[code]);
  await as("");
 }
 await rpc("answer",{...seat,idx:0,answer:["a"]});
 await as(teacher);
 for(const phase of ["open","reveal"])await rpc("advance",{code,phase,idx:0});
 const result=await rpc("state",{code});
 assert.deepEqual(result.gradedRounds,[0]);assert.equal(result.board[0].rounds[0][0],true);
 await as("");assert.equal((await rpc("state",seat)).board[0].rounds,null);
}
console.log("Presentation clocks, permissions, lobby signals and host-only awards passed");
for (const mode of ["classic","teams","racing","boss","tug"]) {
  const c=crypto.randomUUID();
  await as(teacher);
  await rpc("roster",{id:c,name:"Auto Next "+mode,students:[{id:"001",name:"Alpha"},{id:"002",name:"Beta"}],pins:[{id:"001",pin:"123456"},{id:"002",pin:"123456"}]});
  const round={kind:"Multiple choice",seconds:90,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"]};
  const autoCode=await rpc("host",{classId:c,quiz:{...quiz,questions:[round,round]}});
  const room={code:autoCode};
  const control=(op,phase,idx,count)=>rpc(op,{...room,phase,idx,count});
  // Test-only privileged clock manipulation inside isolated PGlite. The host
  // deliberately has no direct update grant on these internal timing columns.
  const backdate=async sql=>{await db.exec("reset role");try{await db.query(sql,[autoCode]);}finally{await as(teacher);}};
  assert.equal((await rpc("state",room)).autoNext,false);
  if(mode==="teams")await rpc("teams",{...room,count:2});
  if(mode==="racing")await rpc("racing",{...room,count:1});
  if(mode==="boss"||mode==="tug")await rpc("arena",{...room,count:mode==="boss"?2:3});
  await as("");
  const seats=[];
  for(const student of ["001","002"])seats.push({...room,token:await rpc("join",{...room,name:student,student,pin:"123456",look:{characterId:"fox",color:"red",item:"none"}})});
  await assert.rejects(rpc("auto_settings",{...seats[0],phase:"lobby",idx:-1,count:5}));
  await assert.rejects(rpc("auto_tick",{...seats[0],phase:"lobby",idx:-1}));
  await as(teacher);
  const lobby=await rpc("state",room);
  assert.equal(await control("auto_tick","lobby",lobby.idx),false);
  await control("auto_settings","lobby",lobby.idx,5);
  assert.equal(await control("auto_tick","lobby",lobby.idx),false);
  await control("advance","lobby",lobby.idx);
  assert.equal(await control("auto_tick","open",0),false);
  await as(other);await assert.rejects(control("auto_settings","open",0,5));
  await as("");
  await rpc("answer",{...seats[0],idx:0,answer:["a"]});
  assert.ok(!(await rpc("state",seats[0])).autoNext);
  await as(teacher);
  assert.equal(await control("auto_tick","open",0),false);
  await rpc("pause",{...room,idx:0});
  assert.equal(await control("auto_tick","open",0),false);
  await rpc("resume",{...room,idx:0});
  await as("");
  await rpc("answer",{...seats[1],idx:0,answer:["a"]});
  await as(teacher);
  assert.equal((await rpc("state",room)).autoReady,true);
  const duplicate=await Promise.all([control("auto_tick","open",0),control("auto_tick","open",0)]);
  assert.equal(duplicate.filter(Boolean).length,1);
  assert.equal((await rpc("state",room)).phase,"reveal");
  assert.equal(await control("auto_tick","reveal",0),false);
  await control("auto_settings","reveal",0,0);
  await backdate("update desk_games set auto_revealed_at=clock_timestamp()-interval '20 seconds' where code=$1");
  assert.equal(await control("auto_tick","reveal",0),false);
  await control("auto_settings","reveal",0,8);
  assert.equal(await control("auto_tick","reveal",0),false);
  await backdate("update desk_games set auto_revealed_at=clock_timestamp()-interval '20 seconds' where code=$1");
  assert.equal(await control("auto_tick","reveal",0),true);
  assert.equal((await rpc("state",room)).idx,1);
  assert.equal(await control("auto_tick","reveal",0),false);
  // No responses: only the authoritative timer can reveal.
  await backdate("update desk_games set started=clock_timestamp()-interval '100 seconds' where code=$1");
  assert.equal(await control("auto_tick","open",1),true);
  await backdate("update desk_games set auto_revealed_at=clock_timestamp()-interval '20 seconds' where code=$1");
  const finish=await Promise.all([control("auto_tick","reveal",1),control("auto_tick","reveal",1)]);
  assert.equal(finish.filter(Boolean).length,1);
  assert.equal((await rpc("state",room)).phase,"finished");
  assert.equal(await control("auto_tick","finished",1),false);
  await as("");
  assert.equal((await rpc("state",seats[0])).profile.xp,25);
}
await as(teacher);
console.log("Auto Next passed: manual default, all-seat and timer gates, five modes, pause, disable/re-enable, reveal delays, stale/duplicate/unauthorized requests, final awards once.");
const code = await rpc("host", { classId, quiz });
await as(other);
assert.equal((await db.query("select * from desk_games")).rows.length, 0);
await assert.rejects(rpc("state", { code }));
await as("");
const join = {
  code,
  name: "Player",
  student: "001",
  pin: "123456",
  look: { characterId: "fox", color: "red", item: "none" },
};
assert.ok((await rpc("join", { ...join, pin: "000000" })).error);
await as(teacher);
// Isolate racing rewards from the grade and XP fixtures below.
const raceClass = crypto.randomUUID();
await rpc("roster", {
  id: raceClass,
  name: "Circuit",
  students: [{ id: "001", name: "Runner" }],
  pins: [{ id: "001", pin: "123456" }],
});
const lap = {
  ...quiz.questions[9],
  options: ["a", "b", "c", "d"].map((id) => ({ id, text: id })),
};
const raceCode = await rpc("host", {
  classId: raceClass,
  quiz: { ...quiz, questions: [lap, lap, lap, lap, quiz.questions[4]] },
});
const mode = { code: raceCode, count: 1 };
await as(other);
await assert.rejects(rpc("racing", mode));
await as("");
const racer = {
  code: raceCode,
  token: await rpc("join", { ...join, code: raceCode }),
};
const power = (idx, power) => rpc("power", { ...racer, idx, power });
await assert.rejects(rpc("racing", { ...mode, token: racer.token }));
await as(teacher);
await rpc("racing", mode);
const step = async (phase, idx, op = "advance") => {
  await as(teacher);
  await rpc(op, { code: raceCode, phase, idx });
  await as("");
};
await step("lobby", -1);
await as(teacher);
await assert.rejects(rpc("racing", { ...mode, count: 0 }));
await as("");
await assert.rejects(power(0, "fake"));
await assert.rejects(
  rpc("power", { ...racer, token: "wrong", idx: 0, power: "double" }),
);
await power(0, "double");
await assert.rejects(power(0, "hint"));
await rpc("answer", { ...racer, idx: 0, answer: ["a"] });
assert.equal((await rpc("state", racer)).board[0].score, 0);
await step("open", 0);
assert.equal((await rpc("state", racer)).board[0].score, 2000);
await step("reveal", 0);
await assert.rejects(power(1, "double"));
await power(1, "shield");
await rpc("answer", { ...racer, idx: 1, answer: ["b"] });
await step("open", 1);
const shielded = (await rpc("state", racer)).board[0];
assert.equal(shielded.last.correct, false);
assert.equal(shielded.streak, 1);
assert.equal(shielded.score, 2000);
await step("reveal", 1);
await power(2, "hint");
const hint = await rpc("state", racer);
assert.equal(hint.eliminated.length, 2);
assert.ok(!hint.eliminated.includes("a") && !hint.q.key);
assert.deepEqual((await rpc("state", racer)).eliminated, hint.eliminated);
await as(teacher);
assert.equal((await rpc("state", { code: raceCode })).eliminated, null);
await step("open", 2, "skip");
await step("reveal", 2);
await power(3, "hint");
await step("open", 3);
await step("reveal", 3);
await assert.rejects(power(4, "hint"));
await step("open", 4);
await step("reveal", 4);
assert.equal((await rpc("state", racer)).phase, "finished");
console.log(
  "Racing passed: host control, isolation, once-only powers, score, shield, hint privacy and skip refund",
);
await as(teacher);
await as("");
const token = await rpc("join", join);
assert.equal(await rpc("join", join), token);
for (let idx = 0; idx < 10; idx++) {
  await as(teacher);
  await rpc("advance", { code, phase: idx ? "reveal" : "lobby", idx: idx - 1 });
  await as("");
  const state = await rpc("state", { code, token });
  if (idx === 0)
    await assert.rejects(rpc("power", { code, token, idx, power: "double" }));
  assert.ok(
    !JSON.stringify(state).includes("hidden") &&
      !state.q.key &&
      !state.board[0].student,
  );
  const answer = [
    ["a"],
    ["b", "a"],
    [" A "],
    ["12", "51"],
    ["a"],
    ["sun"],
    ["a"],
    ["a"],
    ["a"],
    ["wrong"],
  ][idx];
  await rpc("answer", { code, token, idx, answer });
  await rpc("answer", { code, token, idx, answer });
  assert.equal((await rpc("state", { code, token })).board[0].last, null);
  await as(teacher);
  await rpc("advance", { code, idx, phase: "open" });
  const reveal = await rpc("state", { code });
  assert.equal(
    reveal.board[0].last.correct,
    [4, 5].includes(idx) ? null : idx !== 9,
  );
}
await rpc("advance", { code, idx: 9, phase: "reveal" });
assert.equal((await rpc("state", { code })).board[0].score, 7350);
console.log(
  "Classroom SQL passed • ownership, PIN, reconnect, 10 types, reveal, idempotent scoring and streaks",
);
assert.equal((await rpc("state", { code })).profile, null);
await assert.rejects(rpc("advance", { code, idx: 9, phase: "reveal" }));
const second = await rpc("host", { classId, quiz });
await as("");
assert.deepEqual((await rpc("state", { code, token })).profile, {
  xp: 185,
  coins: 75,
  unlocked: [],
});
const look = {
  characterId: "dragon",
  color: "teal",
  item: "halo",
  hair: "tails",
  outfit: "armor",
  face: "242132",
};
await assert.rejects(rpc("equip", { code, token, look }));
await assert.rejects(rpc("join", { ...join, code: second, look }));
const seat = {
  code: second,
  token: await rpc("join", { ...join, code: second }),
};
await assert.rejects(rpc("equip", { ...seat, look }));
await assert.rejects(
  rpc("equip", { ...seat, look: { ...look, hair: "x" }, purchase: "dragon" }),
);
for (const face of ["000040", "555555", "00000", 123123, null, {}, "0000000"]) {
  await assert.rejects(
    rpc("equip", { ...seat, look: { ...look, face }, purchase: "dragon" }),
    /Invalid avatar/,
  );
}
for (let i = 0; i < 2; i++)
  await rpc("equip", { ...seat, look, purchase: "dragon" });
assert.deepEqual((await rpc("state", seat)).profile, {
  xp: 185,
  coins: 45,
  unlocked: ["dragon"],
});
await as(teacher);
const third = await rpc("host", { classId, quiz });
await as("");
const restored = await rpc("join", { ...join, code: third, restore: true });
assert.deepEqual(
  (await rpc("state", { code: third, token: restored })).board[0].look,
  look,
);
await as(teacher);
console.log(
  "Hero rewards, authorization, repeat purchase and restoration passed",
);
await as("");
const progress = (args = {}) =>
  rpc("progress", { code, student: join.student, pin: join.pin, ...args });
assert.ok((await progress({ pin: "000000" })).error);
assert.ok((await progress({ student: "missing" })).error);
const summary = await progress();
assert.equal(summary.history.length, 1);
assert.deepEqual(summary.history[0], {
  date: summary.history[0].date,
  fastest: summary.history[0].fastest,
  climb: 0,
  title: "Art",
  subject: "",
  score: 7350,
  rank: 1,
  total: 8,
  correct: 7,
  streak: 7,
});
assert.deepEqual(summary.look, look);
assert.deepEqual(summary.unlocked, ["dragon"]);
assert.ok(!JSON.stringify(summary).includes(token));
assert.deepEqual(summary.daily, { finish: 1, correct: 7, streak: 7 });
assert.equal(summary.seasons.length, 3);
assert.ok(
  summary.seasons.every((s) => s.rank === 1 && s.me && s.points === 7350),
);
const claim = { action: "claim", item: "correct", day: summary.day };
assert.ok((await progress({ ...claim, day: "2000-01-01" })).error);
assert.ok((await progress({ ...claim, pin: "666666" })).error);
assert.equal((await progress(claim)).coins, 55);
assert.equal((await progress(claim)).coins, 55);
assert.ok((await progress({ action: "buy", item: "unknown", cost: -1 })).error);
assert.ok((await progress({ action: "wear", item: "puff" })).error);
const pet = { action: "buy", item: "puff", cost: 0 };
assert.ok((await progress({ ...pet, pin: "666666" })).error);
const unchanged = await progress();
assert.equal(unchanged.coins, 55);
assert.deepEqual(unchanged.inventory, []);
const ownedPet = await progress(pet);
assert.equal(ownedPet.coins, 20);
assert.deepEqual(ownedPet.inventory, ["puff"]);
const repeated = await progress(pet);
assert.equal(repeated.coins, 20);
assert.deepEqual(repeated.inventory, ["puff"]);
assert.equal((await progress()).gear.pet, "puff");
assert.ok((await progress({ action: "buy", item: "ember" })).error);
assert.equal((await rpc("state", seat)).board[0].look.rewards, "puff");
await assert.rejects(
  rpc("equip", { ...seat, look: { ...look, rewards: "ember" } }),
);
assert.deepEqual((await progress({ action: "remove", item: "puff" })).gear, {});
assert.equal((await progress({ action: "wear", item: "puff" })).coins, 20);
console.log(
  "Progression passed: private seasons, daily limits, PIN checks, no double charge, inventory and room cosmetics",
);

for (let i = 0; i < 5; i++)
  assert.ok((await progress({ pin: "000000" })).error);
assert.ok((await progress()).error);
await as(teacher);
// Synthetic class on a local, disposable Postgres instance. Use reduced bcrypt
// cost for fixture PINs only, and exercise the real join and answer functions.
const students = Array.from({ length: 50 }, (_, n) => ({
  id: String(n),
  name: "Seat " + n,
}));
await rpc("roster", { id: classId, name: "Simulation", students, pins: [] });
await db.exec("reset role");
await db.query(
  "insert into desk_pins(owner,class_id,student,hash) select $1,$2,n::text,extensions.crypt('123456',extensions.gen_salt('bf',4)) from generate_series(0,49) n",
  [teacher, classId],
);
await as(teacher);
const room = await rpc("host", {
  classId,
  quiz: { ...quiz, questions: quiz.questions.slice(0, 2) },
});
const teams = (count) => rpc("teams", { code: room, count });
await assert.rejects(teams(5));
await teams(2);
await assert.rejects(
  rpc("advance", { code: room, idx: -1, phase: "lobby" }),
  /one player per team/,
);
await as("");
const seats = await Promise.all(
  students.map(async (s) => ({
    code: room,
    token: await rpc("join", {
      ...join,
      code: room,
      name: s.name,
      student: s.id,
    }),
  })),
);
await assert.rejects(
  rpc("equip", { ...seats[0], look, purchase: "dragon" }),
  /Hero locked/,
);
await assert.rejects(rpc("teams", { ...seats[0], count: 4 }));
const lobby = await rpc("state", seats[0]);
assert.equal(lobby.teamCount, 2);
assert.equal(lobby.board.filter((p) => p.team === 1).length, 25);
await as(teacher);
await teams(0);
assert.ok(
  (await rpc("state", { code: room })).board.every((p) => p.team === null),
);
await teams(4);
let split = await rpc("state", { code: room });
assert.deepEqual(
  [0, 1, 2, 3].map((i) => split.board.filter((p) => p.team === i).length),
  [13, 13, 12, 12],
);
const arena = (count) => rpc("arena", { code: room, count });
await as(other);
await assert.rejects(arena(2));
await as(teacher);
await assert.rejects(arena(4));
await arena(2);
assert.equal((await rpc("state", { code: room })).arena, "boss");
await assert.rejects(teams(2));
await rpc("racing", { code: room, count: 0 });
await teams(3);
await arena(3);
split = await rpc("state", { code: room });
assert.equal(split.arena, "tug");
assert.equal(split.board.filter((p) => p.team === 1).length, 25);
await rpc("advance", { code: room, idx: -1, phase: "lobby", countdown: true });
assert.equal((await rpc("state", { code: room })).q, null);
await assert.rejects(teams(2));
await assert.rejects(arena(2));
await as("");
await assert.rejects(rpc("equip", { ...seats[0], look, purchase: "dragon" }));
const answer = (seat, idx = 0) =>
  rpc("answer", { ...seat, idx, answer: idx ? ["b", "a"] : ["a"] });
await assert.rejects(answer(seats[0]));
await new Promise((resolve) => setTimeout(resolve, 3100));
await answer(seats[0]);
await assert.rejects(rpc("skip", { ...seats[0], idx: 0 }));
await as(teacher);
await rpc("pause", { code: room, idx: 0 });
await as("");
const frozen = await rpc("state", seats[0]);
assert.equal(frozen.paused, true);
assert.ok(frozen.board.every((p) => p.hits === 0));
assert.ok(!frozen.q.key);
await assert.rejects(answer(seats[1]));
assert.equal((await rpc("state", seats[1])).left, frozen.left);
await as(teacher);
await rpc("resume", { code: room, idx: 0 });
await rpc("skip", { code: room, idx: 0 });
const skipped = await rpc("state", { code: room });
assert.equal(skipped.gradedTotal, 1);
assert.ok(
  skipped.q.skipped && skipped.board.every((p) => !p.answered && p.score === 0),
);
await rpc("advance", { code: room, phase: "reveal", idx: 0 });
await as("");
await Promise.all(seats.flatMap((s) => [answer(s, 1), answer(s, 1)]));
await as(teacher);
await rpc("advance", { code: room, phase: "open", idx: 1 });
await rpc("advance", { code: room, phase: "reveal", idx: 1 });
assert.ok(
  (await rpc("state", { code: room })).board.every((p) => p.hits === 1),
);
const saved = (
  await db.query("select players from desk_games where code=$1", [room])
).rows[0].players;
assert.equal(saved.length, 50);
assert.ok(
  saved.every((p) => p.team === split.board.find((x) => x.id === p.id).team),
);
console.log(
  "Team mode passed: host access, minimum seats, stable assignments and report data",
);
assert.ok(
  saved.every((p) => p.score === 1000 && Object.keys(p.answers).length === 1),
);
console.log(
  "50 seats passed: countdown, freeze, resume, skip, 100 submissions, 50 saved grades.",
);
await as("");
assert.deepEqual((await rpc("state", seats[0])).profile, {
  xp: 25,
  coins: 10,
  unlocked: [],
});
const report = await progress({ code: room, student: "0" });
assert.equal(report.history.length, 1);
assert.ok(report.seasons.every((r) => r.rank === 1 && r.size === 50));
assert.equal(report.seasons.filter((r) => r.me).length, 3);
assert.deepEqual(report.inventory, []);
assert.ok(
  (
    await progress({
      code: room,
      student: "0",
      action: "claim",
      item: "correct",
      day: report.day,
    })
  ).error,
);
assert.equal(report.history[0].total, 1);
assert.equal(report.history[0].rank, 1);
assert.ok(!JSON.stringify(report).includes("Seat "));
await as(teacher);
await db.query("update desk_games set archived=true where code=$1", [room]);
await as("");
assert.deepEqual((await progress({ code: room, student: "0" })).history, []);
assert.deepEqual((await progress({ code: room, student: "0" })).seasons, []);
console.log(
  "Student progress passed: PIN lockout, filtered history, ties, skips and archives",
);
const reserve = async () =>
  (await db.query("select reserve_quiz_generation() as ok")).rows[0].ok;
await as("");
await assert.rejects(reserve());
await as(teacher);
for (let i = 0; i < 20; i++) assert.equal(await reserve(), true);
assert.equal(await reserve(), false);
await as(other);
assert.equal(await reserve(), true);
await assert.rejects(db.query("select * from classroom_private.quiz_ai_usage"));
console.log("AI allowance passed: anonymous denial, per-user cap, isolation");
const cards = async (args) =>
  (
    await db.query("select quiz_roster_cards($1) as data", [
      JSON.stringify({ id: classId, ...args }),
    ])
  ).rows[0].data;
assert.deepEqual(await cards({ action: "list" }), []);
await assert.rejects(cards({ action: "reset", studentId: "0", pin: "999999" }));
await as("");
await assert.rejects(cards({ action: "list" }));
await as(teacher);
const more = {
  action: "add",
  name: "Simulation",
  entries: [{ id: "0001", name: "Fictional", pin: "024579" }],
};
const added = await cards(more);
assert.equal(added.students.length, 51);
assert.ok(!JSON.stringify(added).includes("024579"));
await assert.rejects(cards(more));
const before = (await cards({ action: "list" })).find((x) => x.id === "0");
assert.deepEqual(Object.keys(before).sort(), ["id", "locked", "look", "xp"]);
await cards({ action: "reset", studentId: "0", pin: "987654" });
assert.deepEqual(
  (await cards({ action: "list" })).find((x) => x.id === "0"),
  before,
);
await as("");
assert.ok((await progress({ code: room, student: "0" })).error);
assert.equal(
  (await progress({ code: room, student: "0", pin: "987654" })).xp,
  25,
);
await as(teacher);
const created = await cards({ ...more, id: crypto.randomUUID(), create: true });
assert.deepEqual(created.students, [{ id: "0001", name: "Fictional" }]);
console.log(
  "Class cards passed: create, append, duplicate protection, owner-only access, PIN reset and XP preservation",
);
const remove = async (args) =>
  (
    await db.query("select quiz_teacher_delete($1) done", [
      JSON.stringify(args),
    ])
  ).rows[0].done;
const doc = async (id) =>
  (await db.query("select data from desk_docs where id=$1", [id])).rows[0]
    ?.data;
const gameKey = async (code) =>
  (
    await db.query("select code,created::text from desk_games where code=$1", [
      code,
    ])
  ).rows[0];
const studentDelete = {
  kind: "student",
  id: classId,
  expected: await doc(classId),
  student: "0",
};
const classDelete = { ...studentDelete, kind: "class" };
const quizDelete = { kind: "quiz", id, expected: await doc(id) };
const resultDelete = { kind: "game", ...(await gameKey(room)) };
for (const uid of [other, ""]) {
  await as(uid);
  for (const action of [studentDelete, classDelete, quizDelete, resultDelete])
    await assert.rejects(remove(action));
}
await as(teacher);
await assert.rejects(remove({ ...studentDelete, student: "absent" }));
await assert.rejects(remove({ ...resultDelete, created: "2000-01-01" }));
const remaining = await remove(studentDelete);
assert.equal(remaining.students.length, 50);
assert.equal(
  (await cards({ action: "list" })).some((s) => s.id === "0"),
  false,
);
await assert.rejects(remove(classDelete));
await assert.rejects(
  cards({ ...more, entries: [{ ...more.entries[0], id: "0" }] }),
  /retired/,
);
await as("");
await assert.rejects(rpc("state", seats[0]));
await rpc("state", seats[1]);
assert.ok((await progress({ code: room, student: "0", pin: "987654" })).error);
await as(teacher);
await remove({ ...classDelete, expected: remaining });
assert.equal(await doc(classId), undefined);
assert.deepEqual(await cards({ action: "list" }), []);
await as("");
await assert.rejects(rpc("state", seats[1]));
await as(teacher);
await remove(quizDelete);
assert.equal(await doc(id), undefined);
assert.ok(await gameKey(room));
await remove(resultDelete);
await assert.rejects(remove(resultDelete));
assert.equal(await gameKey(room), undefined);
assert.ok(await doc(created.id));
console.log(
  "Teacher deletes passed: ownership, stale state, PINs, token revocation, ID retirement and archived history",
);
// Classic quiz history uses the existing table policies and FK cascades.
await db.exec("reset role; create publication supabase_realtime");
for (const migration of [
  "0001_quiz_editor",
  "0002_game_lobby",
  "0003_question_loop",
  "0004_scoring",
  "0005_character_avatars",
]) {
  await db.exec(
    readFileSync("supabase/migrations/" + migration + ".sql", "utf8"),
  );
}
await as(teacher);
const classicId = crypto.randomUUID();
await db.query("insert into quizzes(id,title) values ($1,'Fictional quiz')", [
  classicId,
]);
await db.query(
  "insert into games(quiz_id,host_id,join_code,status) values ($1,$2,'234567','finished'), ($1,$2,'345678','lobby')",
  [classicId, teacher],
);
const deleteGame = async () =>
  (await db.query("delete from games where join_code='234567' returning id"))
    .rows.length;
const deleteQuiz = async () =>
  (await db.query("delete from quizzes where id=$1 returning id", [classicId]))
    .rows.length;
await as(other);
assert.equal(await deleteGame(), 0);
assert.equal(await deleteQuiz(), 0);
await as(teacher);
assert.equal(await deleteGame(), 1);
assert.equal(await deleteQuiz(), 1);
assert.equal(
  (await db.query("select id from games where quiz_id=$1", [classicId])).rows
    .length,
  0,
);
console.log("Classic game and quiz deletion passed: owner RLS and cascades");
await db.close();
