import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
const db=await connectionFixture(),q=async(s,a=[])=>(await db.query(s,a)).rows[0]?.v;
const sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
const ids=Array.from({length:5},()=>crypto.randomUUID());
const [owner,reviewer,a,b,c]=ids;
const sessions=new Map(ids.map(u=>[u,crypto.randomUUID()]));
async function role(u){
 await db.exec("reset role");
 await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false)",[u||"",sessions.get(u)||""]);
 await db.exec("set role "+(u?"authenticated":"anon"));
}
async function admin(){await db.exec("reset role")}
try{
 await admin();
 for(const n of ["expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards","public_reward_lifetime_quiz","classroom_bingo"]){
  try{await db.exec(sql(n))}catch(e){throw Error(n+": "+e.message,{cause:e})}
 }
 const migration=sql("public_find_match_bingo");
 await db.exec(migration.replace(/commit;\s*$/i,"rollback;"));
 assert.equal(await q("select to_regclass('quest_private.public_bingo_cards')::text v"),null);
 await db.exec(migration);
 for(const [u,s] of sessions){await db.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 const quiz=crypto.randomUUID(),edition=crypto.randomUUID();
 const questions=Array.from({length:5},(_,i)=>({kind:"Type answer",text:"Question "+i,key:["rain"],options:[]}));
 await db.query("insert into public.desk_docs(owner,id,kind,data) values($1,$2,'quiz','{}')",[owner,quiz]);
 await db.query("insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests) values($1,$2,$3,'Fixture',$4,'public',true)",[edition,owner,quiz,JSON.stringify(questions)]);
 const compat=async codes=>q("select public.quest_bingo_compatible($1::uuid[]) v",[codes]);
 const call=async(group,op,token,args={})=>q("select public."+(group?"quest_group":"quest_match")+"($1,$2::jsonb) v",[op,JSON.stringify({token,...args})]);
 const find=async(g,u,token)=>{await role(u);return call(g,"find",token,{code:edition,mode:"bingo",nickname:"Blue Comet",hero:"fox"})};
 const state=async(g,u,token,op="state",args={})=>{await role(u);return call(g,op,token,args)};
 const expirePhase=async(g,phase)=>{
  await admin();await db.query("update quest_private."+(g?"lobbies":"matches")+" set deadline=now()-interval '1 second' where mode='bingo' and phase=$1",[phase]);
 };
 await role(null);assert.deepEqual(await compat([edition]),[edition]);
 await admin();const short=crypto.randomUUID();
 await db.query("insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests) values($1,$2,$3,'Short',$4,'public',true)",[short,owner,quiz,JSON.stringify(questions.slice(0,4))]);
 await role(null);assert.deepEqual(await compat([short]),[]);
 const invalid=await call(false,"find",crypto.randomUUID(),{code:short,mode:"bingo",nickname:"Blue Comet",hero:"fox"});assert(invalid.error);
 for(const group of [false,true]){
  const ta=crypto.randomUUID(),tb=crypto.randomUUID();
  const first=await find(group,a,ta);assert.equal(first.phase,group?"ready":"waiting");
  const second=await find(group,b,tb);assert.equal(second.phase,"ready");
  assert.equal(second.bingo,undefined);
  assert.equal((await state(group,a,ta,"ready")).phase,"ready");
  assert.equal((await state(group,b,tb,"ready")).phase,"countdown");
  await expirePhase(group,"countdown");
  const openA=await state(group,a,ta),openB=await state(group,b,tb);
  assert.equal(openA.phase,"open");assert.equal(openA.bingo.cards.length,2);
  assert.equal(openA.bingo.drawn.length,0);
  assert.notDeepEqual(openA.bingo.cards,openB.bingo.cards);
  assert(!JSON.stringify(openA).includes(JSON.stringify(openB.bingo.cards)));
  assert(!JSON.stringify(openA.question).includes("rain"));
  assert.equal((await state(group,c,ta)).phase,"expired");
  const one=await state(group,a,ta,"answer",{round:0,answer:["rain"]});
  assert.equal(one.bingo.drawn.length,0);assert.equal(one.players[one.seat].score,0);
  const dup=await state(group,a,ta,"answer",{round:0,answer:["wrong"]});assert.equal(dup.submitted,true);
  const reveal=await state(group,b,tb,"answer",{round:0,answer:["wrong"]});
  assert.equal(reveal.phase,"reveal");assert.equal(reveal.bingo.drawn.length,1);
  const replay=await state(group,a,ta);
  assert.deepEqual(replay.bingo.drawn,reveal.bingo.drawn);
  assert.equal(reveal.players[reveal.seat].score,0);
  assert(replay.players[replay.seat].score>0);
  // Force a reproducible near-line via synthetic rows, not a production endpoint.
  await admin();const table=group?"lobbies":"matches";
  const match=(await db.query("select id from quest_private."+table+" where mode='bingo' and phase='reveal' order by deadline desc limit 1")).rows[0].id;
  await expirePhase(group,"reveal");
  let o=await state(group,a,ta);assert.equal(o.phase,"open");
  // Advance through the rest of the initial bank without answers.
  for(let round=1;round<5;round++){
   await expirePhase(group,"open");await state(group,a,ta);
   await expirePhase(group,"reveal");o=await state(group,a,ta);
  }
  assert.equal(o.phase,"open");assert.equal(o.bingo.overtime,true);assert.equal(o.round,5);assert.deepEqual(o.bingo.drawn,reveal.bingo.drawn);
  const before=o.players.map(p=>p.score);
  await admin();
  await db.query("update quest_private.public_bingo_cards set drawn=array(select n from generate_series(1,75)n where n<>15),won=false where match_kind=$1 and match_id=$2", [group?"group":"duel",match]);

  await state(group,a,ta,"answer",{round:5,answer:["rain"]});
  const overtime=await state(group,b,tb,"answer",{round:5,answer:["rain"]});
  assert.equal(overtime.points,0);assert.deepEqual(overtime.players.map(p=>p.score),before);
  await expirePhase(group,"reveal");
  const done=await state(group,a,ta);assert.equal(done.phase,"finished");
  assert.equal(done.bingo.winners.length,2); // simultaneous lines
  assert.deepEqual((await state(group,a,ta)).players.map(p=>p.score),before);
  await admin();assert.equal(await q("select count(*)::int v from quest_rewards_private.rounds where match_id=$1 and round_no>=5",[match]),0);
  assert.equal(await q("select has_table_privilege('anon','quest_private.public_bingo_cards','select') v"),false);
 }
 console.log("PASS public Bingo duel/group: isolated cards, authenticated seat binding, shared draw and score isolation, idempotency, early/tied wins, one ungraded repeat cycle, no overtime reward ledger, private table.");
}catch(e){
 console.error("FAIL",e.message,e.stack?.split("\n").slice(0,5).join("\n"),"position",e.internalPosition,"context",e.where);

 if(e.internalQuery&&e.internalPosition){const p=Number(e.internalPosition)-1;console.error(e.internalQuery.slice(Math.max(0,p-450),p+450));}
 process.exitCode=1;
}finally{await db.close()}

