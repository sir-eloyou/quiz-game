import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import pg from "pg";
const url=process.env.LOCAL_COLLECTION_DB;
assert.match(url??"",/^postgres(?:ql)?:\/\/[^@]*@127\.0\.0\.1:\d+\/postgres$/);
const pool=new pg.Pool({connectionString:url,max:16});
const admin=await pool.connect(),q=(sql,args=[])=>admin.query(sql,args);
const [teacher,learner,A,B]=Array.from({length:4},()=>crypto.randomUUID());
const ts=crypto.randomUUID(),ls=crypto.randomUUID();
const sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
try{
 await q(`create schema auth;create schema extensions;create role anon;create role authenticated;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'is_anonymous','false')$$;
 grant usage on schema auth to anon,authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 create publication supabase_realtime;`);
 for(const name of readdirSync("supabase/migrations").filter(x=>x.endsWith(".sql")).sort())await q(readFileSync("supabase/migrations/"+name,"utf8"));
 for(const n of ["student_identity","linked_room_admission","linked_student_rewards","linked_hero_unlock","expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards","personal_hero_collection_phase1","personal_hero_collection_phase2"])await q(sql(n));
 for(const [u,s] of [[teacher,ts],[learner,ls]]){await q("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await q("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await q("select set_config('test.uid',$1,false),set_config('test.session',$2,false)",[teacher,ts]);await q("set role authenticated");
 for(const id of [A,B])await q("select public.classroom('roster',$1)",[JSON.stringify({id,name:"Synthetic",students:[{id:"s1",name:"Synthetic"}],pins:[{id:"s1",name:"Synthetic",pin:"123456"}]})]);
 await q("reset role");
 const links=[];for(const id of [A,B]){const r=await q("insert into student_identity_private.links(owner,class_id,student,user_id,state,blocked,verified_at) values($1,$2,'s1',$3,'active',false,now()) returning id",[teacher,id,learner]);links.push(r.rows[0].id);}
 await q("update desk_pins set coins=100 where class_id in ($1,$2)",[A,B]);
 const calls=async(args)=>{
  const connections=await Promise.all(args.map(()=>pool.connect()));
  try{await Promise.all(connections.map(async c=>{await c.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false)",[learner,ls]);await c.query("set role authenticated")}));
    return await Promise.all(connections.map(async(c,i)=>(await c.query("select public.quest_hero_collection_manage('buy',$1) v",[JSON.stringify({...args[i],expectedAccount:learner})])).rows[0].v));
  }finally{await Promise.all(connections.map(async c=>{await c.query("reset role");c.release()}));}
 };
 const responses=await calls(Array.from({length:10},(_,i)=>({linkId:links[i%2],kind:"cosmetic",sku:"peace-dove"})));
 assert.equal(responses.filter(x=>x.charged===35).length,1);assert.equal(responses.filter(x=>x.alreadyOwned&&x.charged===0).length,9);
 assert.equal((await q("select sum(coins)::int n from desk_pins where class_id in ($1,$2)",[A,B])).rows[0].n,165);
 assert.equal((await q("select count(*)::int n from hero_collection_private.receipts where user_id=$1 and sku='peace-dove'",[learner])).rows[0].n,1);
 assert.equal((await q("select count(*)::int n from hero_collection_private.purchase_events where sku='peace-dove'")).rows[0].n,1);
 await q("update hero_collection_private.refresh_limits set until_at=now()-interval '1 second'");
 await q("update desk_pins set coins=40 where class_id=$1",[A]);
 const two=await calls([{linkId:links[0],kind:"cosmetic",sku:"lily-crown"},{linkId:links[0],kind:"cosmetic",sku:"olive-wreath"}]);
 assert.equal(two.filter(x=>x.ok&&x.charged>0).length,1);assert.equal(two.filter(x=>x.error).length,1);
 assert.ok([5,15].includes((await q("select coins from desk_pins where class_id=$1",[A])).rows[0].coins));
 // Legacy and personal shop competing for the same SKU in the same source wallet.
 await q("update hero_collection_private.refresh_limits set until_at=now()-interval '1 second'");
 await q("update desk_pins set coins=100 where class_id=$1",[A]);
 const [x,y]=await Promise.all([pool.connect(),pool.connect()]);
 try{
  for(const c of [x,y]){await c.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false)",[learner,ls]);await c.query("set role authenticated")}
  await Promise.allSettled([
   x.query("select public.quest_hero_collection_manage('buy',$1)",[JSON.stringify({expectedAccount:learner,linkId:links[0],kind:"cosmetic",sku:"ember"})]),
   y.query("select public.quest_linked_rewards('buy',$1)",[JSON.stringify({linkId:links[0],item:"ember"})])
  ]);
 }finally{for(const c of [x,y]){await c.query("reset role");c.release()}}
 const retry=await calls([{linkId:links[0],kind:"cosmetic",sku:"ember"}]);
 assert.ok(retry[0].ok);assert.equal((await q("select coins from desk_pins where class_id=$1",[A])).rows[0].coins,50);
 assert.equal((await q("select count(*)::int n from hero_collection_private.receipts where user_id=$1 and sku='ember'",[learner])).rows[0].n,1);
 console.log("PASS native PostgreSQL 16: 10 independent concurrent sessions across two verified class wallets charged exactly once, 9 no-charge replays; two simultaneous different items on insufficient shared balance yielded one purchase, one denial, no negative coins; racing legacy/personal shop purchase followed by retry charged only once.");
}finally{admin.release();await pool.end();}
