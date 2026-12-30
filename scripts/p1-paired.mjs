// Isolated real PostgreSQL comparison. All accounts, seats and data synthetic.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {Pool} from "pg";
import {performance} from "node:perf_hooks";
import {setTimeout as sleep} from "node:timers/promises";
const url=new URL(process.env.CAPACITY_DATABASE_URL||"postgres://localhost/INVALID");
assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/lobby_perf_fixture");
const pool=new Pool({connectionString:url.toString(),max:24,connectionTimeoutMillis:90000,statement_timeout:60000});
const teacher={uid:randomUUID(),session:randomUUID()},classId=randomUUID(),quizId=randomUUID();
const students=Array.from({length:200},(_,i)=>({student:String(i+1),name:"Synthetic "+(i+1),uid:randomUUID(),session:randomUUID(),linkId:randomUUID()}));
const quiz={id:quizId,title:"Isolated lobby benchmark",questions:[{kind:"Multiple choice",text:"Question",seconds:120,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"],note:"Synthetic"}],speed:false,bonus:false};
const look={characterId:"fox",color:"blue",item:"none"},pin="123456";
let errors=0,results=[];
const apply=f=>pool.query(readFileSync(f,"utf8"));
async function request(actor,name,op,args){
 const start=performance.now(),client=await pool.connect(),got=performance.now();
 try{await client.query("begin");await client.query(actor?"set local role authenticated":"set local role anon");
  await client.query("select set_config('test.uid',$1,true),set_config('test.session',$2,true),set_config('request.headers',$3,true)",[actor?.uid||"",actor?.session||"",JSON.stringify({"x-forwarded-for":"192.0.2.10"})]);
  const {rows:[r]}=name==="alias"?await client.query("select public.cq_resolve_short_code($1,$2) as v",[args.code,"game"]):await client.query("select public."+name+"($1,$2) as v",[op,JSON.stringify(args)]);
  assert.ok(!r.v?.error,"RPC rejected "+op);await client.query("commit");
  return {value:r.v,ms:performance.now()-start,queue:got-start,tx:performance.now()-got};
 }catch(e){errors++;await client.query("rollback").catch(()=>{});throw e}finally{client.release()}
}
const room=(actor,op,args)=>request(actor,"classroom",op,args);
const linked=(actor,op,args)=>request(actor,"quest_linked_room",op,args);

const cpu=()=>Number(readFileSync("/sys/fs/cgroup/cpu.stat","utf8").match(/usage_usec (\d+)/)[1]);
const p95=xs=>+xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*.95)-1].toFixed(1);
async function wave(pair,n,kind,stage,fn,delayed=true){
 const before=cpu(),start=performance.now();
 const rows=await Promise.all(students.slice(0,n).map(async(p,i)=>{
   const t=performance.now(),lag=75+(i*37)%126;
   if(delayed)await sleep(lag);
   const row=await fn(p,i);
   if(delayed)await sleep(lag);
   return {...row,total:performance.now()-t};
 }));
 const wall=performance.now()-start;
 const stats={pair,n,kind,stage,wall:Math.round(wall),sharedCores:+((cpu()-before)/1000/wall).toFixed(2)};
 for(const key of ["total","queue","tx"])stats[key]=p95(rows.map(x=>x[key]));
 results.push(stats);console.log(JSON.stringify(stats));
 return rows.map(r=>r.value);
}
async function scenario(pair,n,kind){
 const l=kind==="linked";
 const code=(await room(teacher,"host",{classId,quiz})).value;
 const kinds=await wave(pair,n,kind,"room_kind",p=>room(l?p:null,"room_kind",{code}));
 assert(kinds.every(x=>x==="class"));
 if(l){
  const preview=await wave(pair,n,kind,"preview",p=>linked(p,"preview",{code}));
  assert(preview.every((x,i)=>x.eligible&&x.linkId===students[i].linkId));
  const options=await wave(pair,n,kind,"hero_read",p=>request(p,"quest_hero_play","read",{context:"class",code,linkId:p.linkId}));
  assert(options.every(x=>x.eligible.includes(x.selected)));
 }
 const join=p=>l?linked(p,"join",{code,linkId:p.linkId,name:p.name,look:{...look,characterId:"ot-deborah"},personalHero:"ot-deborah",restore:false}):room(null,"join",{code,student:p.student,pin,name:p.name,look,restore:true});
 const seats=await wave(pair,n,kind,"join",join);
 assert(seats.every((v,i)=>l?v.ok&&v.linkId===students[i].linkId&&v.seatId&&!v.token:typeof v==="string"&&v.length>10));
 assert.equal(new Set(seats.map(v=>l?v.seatId:v)).size,n);
 const state=(p,i)=>l?linked(p,"state",{code,linkId:p.linkId}):room(null,"state",{code,token:seats[i]});
 for(const stage of ["first_state","resume"]){
  const snapshots=await wave(pair,n,kind,stage,state);
  assert(snapshots.every((x,i)=>x.phase==="lobby"&&!x.host&&x.board.length===n&&x.mine===x.board.find(y=>y.name===students[i].name)?.id&&x.board.every(y=>!("token" in y||"student" in y))));
 }
 const again=await wave(pair,n,kind,"rejoin",join);
 assert(again.every((v,i)=>l?v.seatId===seats[i].seatId:v===seats[i]));
 const check=await room(teacher,"state",{code});
 assert.equal(check.value.board.length,n);
 if(l){
  const count=errors;
  await assert.rejects(linked(students[1],"state",{code,linkId:students[0].linkId}),/RPC rejected state/);
  assert.equal(errors,count+1); errors--;
 }
}
try{
 const db=(await pool.query("select current_database() db,version() version")).rows[0];assert.equal(db.db,"lobby_perf_fixture");
 assert.equal((await pool.query("select to_regclass('public.desk_games') as v")).rows[0].v,null);
 await pool.query(`create schema auth;create schema extensions;create role anon;create role authenticated;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'email_confirmed_at','2026-01-01')$$;
 grant usage on schema auth to anon,authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;create publication supabase_realtime;`);
 for(const f of readdirSync("supabase/migrations").filter(x=>x.endsWith(".sql")).sort())await apply("supabase/migrations/"+f);
 for(const f of ["student_identity","linked_room_admission","linked_student_rewards","linked_hero_unlock","expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards","room_connection_controls","lobby_snapshot_v1","personal_hero_collection_phase1","personal_hero_collection_phase2","unified_hero_vault"])await apply("supabase/review/"+f+".sql");
 for(const p of [teacher,...students]){await pool.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[p.uid]);await pool.query("insert into auth.sessions(id,user_id) values($1,$2)",[p.session,p.uid]);}
 await pool.query("insert into desk_docs(owner,id,kind,data) values($1,$2,'quiz',$3)",[teacher.uid,quizId,JSON.stringify(quiz)]);
 await room(teacher,"roster",{id:classId,name:"Synthetic class",students:students.map(p=>({id:p.student,name:p.name})),pins:students.map(p=>({id:p.student,name:p.name,pin}))});
 // Seed fixture-only verified account bindings equivalent to the already
 // separately tested student identity link path. No real accounts.
 for(const p of students)await pool.query("insert into student_identity_private.links(id,owner,class_id,student,user_id,state,blocked,verified_at) values($1,$2,$3,$4,$5,'active',false,now())",[p.linkId,teacher.uid,classId,p.student,p.uid]);

 for(const n of [50,100,200]){
  for(const pair of [1,2])for(const kind of pair===1?["manual","linked"]:["linked","manual"])await scenario(pair,n,kind);
  await wave(0,n,"control","pin_only",async p=>{
   const start=performance.now(),client=await pool.connect(),got=performance.now();
   try{
    const r=await client.query("select extensions.crypt($1,hash)=hash ok from desk_pins where owner=$2 and class_id=$3 and student=$4",[pin,teacher.uid,classId,p.student]);
    assert.equal(r.rows[0].ok,true);
    return {queue:got-start,tx:performance.now()-got};
   }finally{client.release()}
  },false);
  writeFileSync("p1-paired.json",JSON.stringify({database:db.version,errors,results},null,2)+"\n");
 }
}finally{await pool.end()}
