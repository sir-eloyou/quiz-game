// Isolated real PostgreSQL comparison. All accounts, seats and data synthetic.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {Pool} from "pg";
import {performance} from "node:perf_hooks";
import {gzipSync} from "node:zlib";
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
 const start=performance.now(),client=await pool.connect();
 try{await client.query("begin");await client.query(actor?"set local role authenticated":"set local role anon");
  await client.query("select set_config('test.uid',$1,true),set_config('test.session',$2,true),set_config('request.headers',$3,true)",[actor?.uid||"",actor?.session||"",JSON.stringify({"x-forwarded-for":"192.0.2.10"})]);
  const {rows:[r]}=name==="alias"?await client.query("select public.cq_resolve_short_code($1,$2) as v",[args.code,"game"]):await client.query("select public."+name+"($1,$2) as v",[op,JSON.stringify(args)]);
  assert.ok(!r.v?.error,JSON.stringify(r.v));await client.query("commit");
  return {value:r.v,ms:performance.now()-start,bytes:Buffer.byteLength(JSON.stringify(r.v)),gz:gzipSync(JSON.stringify(r.v)).length};
 }catch(e){errors++;await client.query("rollback").catch(()=>{});throw e}finally{client.release()}
}
const room=(actor,op,args)=>request(actor,"classroom",op,args);
const linked=(actor,op,args)=>request(actor,"quest_linked_room",op,args);
const quantile=(xs,p)=>Number(xs.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*p)-1)].toFixed(1));
async function batch(variant,repeat,n,kind,op,functions){
 const start=performance.now(),r=await Promise.all(functions.map(fn=>fn()));
 const x={variant,repeat,n,kind,op,p50:quantile(r.map(x=>x.ms),.5),p95:quantile(r.map(x=>x.ms),.95),max:quantile(r.map(x=>x.ms),1),wall:Math.round(performance.now()-start),bytes:r.reduce((a,x)=>a+x.bytes,0),gzipBytes:r.reduce((a,x)=>a+x.gz,0)};
 results.push(x);console.log(JSON.stringify(x));return r.map(x=>x.value);
}
const ver=s=>({version:s.lobbyVersion,boardVersion:s.lobbyBoardVersion});
async function scenario(variant,repeat,n,kind){
 const isLinked=kind==="linked",people=students.slice(0,n);
 const code=(await room(teacher,"host",{classId,quiz})).value;
 const alias=(await pool.query("select code from quest_private.short_codes where room_code=$1",[code])).rows[0].code;
 // Reset only synthetic limiter clocks between independent baseline/candidate waves.
 await pool.query("delete from quest_private.short_code_limits");
 const resolved=await batch(variant,repeat,n,kind,"same NAT short code",people.map(p=>()=>request(isLinked?p:null,"alias",null,{code:alias})));
 assert.ok(resolved.every(v=>v===code));
 const join=p=>isLinked?linked(p,"join",{code,linkId:p.linkId,name:p.name,look}):room(null,"join",{code,student:p.student,pin,name:p.name,look});
 const joins=await batch(variant,repeat,n,kind,"join",people.map(p=>()=>join(p)));
 if(isLinked)assert.ok(joins.every(x=>x.ok));else assert.equal(new Set(joins).size,n);
 const state=(p,i,known)=>isLinked?linked(p,"state",{code,linkId:p.linkId,...(known?{lobbySnapshot:known}:{})}):room(null,"state",{code,token:joins[i],...(known?{lobbySnapshot:known}:{})});
 const all=await batch(variant,repeat,n,kind,"initial lobby",people.map((p,i)=>()=>state(p,i)));
 assert.ok(all.every(s=>s.phase==="lobby"&&s.board.length===n&&s.mine));
 const tags=all.map(s=>s.lobbyVersion?ver(s):null);
 const steady=await batch(variant,repeat,n,kind,"steady lobby",people.map((p,i)=>()=>state(p,i,tags[i])));
 assert.ok(steady.every(s=>variant==="candidate"?s.lobbyUnchanged===true:s.board.length===n));
 await room(teacher,"arena",{code,count:3});
 const changed=await batch(variant,repeat,n,kind,"changed lobby",people.map((p,i)=>()=>state(p,i,tags[i])));
 assert.ok(changed.every(s=>s.arena==="tug"&&(s.board?.length===n||s.lobbyBoardRows?.length===n)));
 // Server-authoritative phase change must return a complete state, not cached lobby.
 await room(teacher,"advance",{code,phase:"lobby",idx:-1});
 await pool.query("update desk_games set started=clock_timestamp()-interval '1 second' where code=$1",[code]);
 const fresh=await batch(variant,repeat,n,kind,"open transition",people.map((p,i)=>()=>state(p,i,tags[i])));
 assert.ok(fresh.every(s=>s.phase==="open"&&s.board.length===n&&!s.q.key&&!s.lobbyUnchanged));
 // Existing validated seat reads are distinct from PIN re-entry. No bcrypt
 // is skipped for a new PIN join; reconnect with actual token is normal state.
 const reconnect=await batch(variant,repeat,n,kind,"same seat reconnect",people.map((p,i)=>()=>state(p,i)));
 assert.ok(reconnect.every((s,i)=>s.mine===fresh[i].mine));
 await pool.query("update desk_games set archived=true where code=$1",[code]);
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
 for(const f of ["student_identity","linked_room_admission","linked_student_rewards","linked_hero_unlock","room_connection_controls"])await apply("supabase/review/"+f+".sql");
 for(const p of [teacher,...students]){await pool.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[p.uid]);await pool.query("insert into auth.sessions(id,user_id) values($1,$2)",[p.session,p.uid]);}
 await pool.query("insert into desk_docs(owner,id,kind,data) values($1,$2,'quiz',$3)",[teacher.uid,quizId,JSON.stringify(quiz)]);
 await room(teacher,"roster",{id:classId,name:"Synthetic class",students:students.map(p=>({id:p.student,name:p.name})),pins:students.map(p=>({id:p.student,name:p.name,pin}))});
 // Seed fixture-only verified account bindings equivalent to the already
 // separately tested student identity link path. No real accounts.
 for(const p of students)await pool.query("insert into student_identity_private.links(id,owner,class_id,student,user_id,state,blocked,verified_at) values($1,$2,$3,$4,$5,'active',false,now())",[p.linkId,teacher.uid,classId,p.student,p.uid]);
 const hash=(await pool.query("select hash from desk_pins where student='1'")).rows[0].hash;
 const costs=await batch("baseline",0,200,"PIN crypto","isolated bcrypt cost 10",students.map(()=>async()=>{const start=performance.now();await pool.query("select extensions.crypt($1,$2)=$2 as ok",[pin,hash]);return {value:true,ms:performance.now()-start,bytes:0,gz:0}}));
 assert.ok(costs.every(Boolean));
 for(const variant of ["baseline","candidate"]){
  if(variant==="candidate")await apply("supabase/review/lobby_snapshot_v1.sql");
  for(let repeat=1;repeat<=2;repeat++)for(const n of [50,100,200])for(const kind of ["manual","linked"])await scenario(variant,repeat,n,kind);
 }
 writeFileSync("lobby-performance-results.json",JSON.stringify({database:db.version,errors,results},null,2));
}finally{await pool.end()}
