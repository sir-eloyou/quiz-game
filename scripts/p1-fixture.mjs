// Isolated real PostgreSQL comparison. All accounts, seats and data synthetic.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {Pool} from "pg";
import {performance} from "node:perf_hooks";

const url=new URL(process.env.CAPACITY_DATABASE_URL||"postgres://localhost/INVALID");
assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/lobby_perf_fixture");
const pool=new Pool({connectionString:url.toString(),max:24,connectionTimeoutMillis:90000,statement_timeout:60000});
const teacher={uid:randomUUID(),session:randomUUID()},classId=randomUUID(),quizId=randomUUID();
const students=Array.from({length:200},(_,i)=>({student:String(i+1),name:"Synthetic "+(i+1),uid:randomUUID(),session:randomUUID(),linkId:randomUUID()}));
const quiz={id:quizId,title:"Isolated lobby benchmark",questions:[{kind:"Multiple choice",text:"Question",seconds:120,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"],note:"Synthetic"}],speed:false,bonus:false};
const pin="123456";
let errors=0;
const apply=f=>pool.query(readFileSync(f,"utf8"));
async function request(actor,name,op,args){
 const start=performance.now(),client=await pool.connect(),got=performance.now();
 try{await client.query("begin");await client.query(actor?"set local role authenticated":"set local role anon");
  await client.query("select set_config('test.uid',$1,true),set_config('test.session',$2,true),set_config('request.headers',$3,true)",[actor?.uid||"",actor?.session||"",JSON.stringify({"x-forwarded-for":"192.0.2.10"})]);
  const {rows:[r]}=name==="alias"?await client.query("select public.cq_resolve_short_code($1,$2) as v",[args.code,"game"]):await client.query("select public."+name+"($1,$2) as v",[op,JSON.stringify(args)]);
  if(r.v?.error && !(name==="quest_linked_room" && op==="state" && r.v.error.startsWith("Linked classroom access unavailable."))) throw Error("RPC rejected "+op);await client.query("commit");
  return {value:r.v,ms:performance.now()-start,queue:got-start,tx:performance.now()-got};
 }catch(e){errors++;await client.query("rollback").catch(()=>{});throw e}finally{client.release()}
}
const room=(actor,op,args)=>request(actor,"classroom",op,args);

export async function setup(size=200){
 students.length=size;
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
 return db;
}
export {students,teacher,classId,quiz,room,request,pool,pin,errors};
