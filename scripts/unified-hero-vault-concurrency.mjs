import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import pg from "pg";
const url=process.env.LOCAL_COLLECTION_DB;assert.match(url??"",/^postgres(?:ql)?:\/\/[^@]*@127\.0\.0\.1:\d+\/postgres$/);
const pool=new pg.Pool({connectionString:url,max:16});const admin=await pool.connect(),q=(sql,args=[])=>admin.query(sql,args);
const [teacher,first,second,A,B,quizId]=Array.from({length:6},()=>crypto.randomUUID()),sessions=new Map([teacher,first,second].map(u=>[u,crypto.randomUUID()]));
const sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
async function as(c,u){await c.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false)",[u,sessions.get(u)]);await c.query("set role authenticated")}
try{
 await q(`create schema auth;create schema extensions;create role anon;create role authenticated;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'is_anonymous','false')$$;
 grant usage on schema auth to anon,authenticated;create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 create publication supabase_realtime;`);
 for(const name of readdirSync("supabase/migrations").filter(x=>x.endsWith(".sql")).sort())await q(readFileSync("supabase/migrations/"+name,"utf8"));
 for(const n of ["student_identity","linked_room_admission","linked_student_rewards","linked_hero_unlock","expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards","room_connection_controls","lobby_snapshot_v1","personal_hero_collection_phase1","personal_hero_collection_phase2","unified_hero_vault"])await q(sql(n));
 for(const [u,s] of sessions){await q("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await q("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await as(admin,teacher);
 const quiz={id:quizId,title:"Synthetic concurrency fixture",questions:[{kind:"Multiple choice",text:"Synthetic",seconds:30,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"]}]};
 await q("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[quizId,JSON.stringify(quiz)]);
 for(const id of [A,B])await q("select public.classroom('roster',$1)",[JSON.stringify({id,name:"Synthetic class",students:[{id:"s1",name:"First"},{id:"s2",name:"Second"}],pins:[{id:"s1",name:"First",pin:"123456"},{id:"s2",name:"Second",pin:"654321"}]})]);
 const code=(await q("select public.classroom('host',$1) v",[JSON.stringify({classId:B,quiz})])).rows[0].v;
 await q("reset role");
 const links=new Map();for(const [id,u,sid] of [[A,first,"s1"],[B,first,"s1"],[A,second,"s2"],[B,second,"s2"]]){const v=await q("insert into student_identity_private.links(owner,class_id,student,user_id,state,blocked,verified_at) values($1,$2,$3,$4,'active',false,now()) returning id",[teacher,id,sid,u]);if(id===B)links.set(u,v.rows[0].id);}
 await q("update desk_pins set coins=100,unlocked=case when student='s1' then array['dragon','owl'] else array['bear'] end,inventory=case when student='s1' then array['peace-dove'] else array['puff'] end where class_id=$1",[A]);
 for(const [u,h,g] of [[first,"dragon",{pet:"peace-dove"}],[second,"bear",{pet:"puff"}]]){await as(admin,u);await q("select public.quest_hero_collection_manage('read','{}')");await q("select public.quest_hero_collection_manage('save',$1)",[JSON.stringify({expectedAccount:u,hero:h,gear:g})]);await q("reset role")}
 const hash=async()=> (await q("select md5(string_agg(to_jsonb(w)::text,'' order by owner,class_id,student)) h from desk_pins w")).rows[0].h;
 const before=await hash();
 const requests=Array.from({length:10},(_,i)=>({u:i%2===0?first:second,h:i%2===0?(i%4===0?"dragon":"owl"):"bear",name:i%2===0?"First":"Second"}));
 const conns=await Promise.all(requests.map(()=>pool.connect()));
 let results;
 try{
  await Promise.all(conns.map((c,i)=>as(c,requests[i].u)));
  results=await Promise.all(conns.map(async(c,i)=>{const x=requests[i];return (await c.query("select public.quest_linked_room('join',$1) v",[JSON.stringify({code,linkId:links.get(x.u),name:x.name,look:{characterId:x.h,color:"blue",item:"none"},restore:false,personalHero:x.h})])).rows[0].v}));
 }finally{for(const c of conns){await c.query("reset role");c.release()}}
 assert.ok(results.every(r=>r.ok),JSON.stringify(results));
 assert.equal(new Set(results.filter((_,i)=>i%2===0).map(r=>r.seatId)).size,1);
 assert.equal(new Set(results.filter((_,i)=>i%2===1).map(r=>r.seatId)).size,1);
 const players=(await q("select players from desk_games where code=$1",[code])).rows[0].players;
 assert.equal(players.length,2);assert.ok(["dragon","owl"].includes(players.find(p=>p.student==="s1").look.characterId));
 assert.equal(players.find(p=>p.student==="s1").look.rewards,"peace-dove");assert.equal(players.find(p=>p.student==="s2").look.characterId,"bear");assert.equal(players.find(p=>p.student==="s2").look.rewards,"puff");
 assert.equal(await hash(),before);console.log("PASS native PostgreSQL 16: ten independent concurrent linked personal joins for two students, exactly two seats, consistent snapshots and no wallet change.");
}finally{admin.release();await pool.end()}
