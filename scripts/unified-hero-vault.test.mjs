import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
const db=await connectionFixture(),q=async(sql,args=[]) => (await db.query(sql,args)).rows[0],sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=v=>{assert.ok(v);checks++};
const [teacher,learner,foreign,A,B,C,quizId]=Array.from({length:7},()=>crypto.randomUUID());
const sessions=new Map([teacher,learner,foreign].map(u=>[u,crypto.randomUUID()]));
const links=new Map(),rooms=new Map();
const admin=()=>db.exec("reset role");
let uid=null;
const role=async(u,anon=false,session=sessions.get(u))=>{await admin();await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false),set_config('test.anonymous',$3,false)",[u||"",session||"",String(anon)]);await db.exec("set role "+(u?"authenticated":"anon"));uid=u;};
const rpc=async(name,op,args)=>(await q("select public."+name+"($1,$2) v",[op,JSON.stringify(args)])).v;
const room=(op,args)=>rpc("classroom",op,args),linked=(op,args)=>rpc("quest_linked_room",op,args);
const play=(op,args)=>rpc("quest_hero_play",op,op==="read"?args:{expectedAccount:uid,...args});
const journey=async()=>(await q("select public.quest_hero_journey() v")).v;
const ctx=cl=>({context:"class",code:rooms.get(cl),linkId:links.get(cl)});
const canonical=(v)=>({characterId:v,color:"blue",item:"none"});
const join=(cl,h)=>linked("join",{code:rooms.get(cl),linkId:links.get(cl),name:"Sample learner",look:canonical(h),restore:false,personalHero:h});
const lookup=async(cl)=>(await q("select players->0 p from desk_games where code=$1",[rooms.get(cl)])).p;
const wallet=async(cl)=>(await q("select coins,unlocked,inventory,equipped,gear,xp from public.desk_pins where class_id=$1",[cl]));
try{
 for(const n of ["expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards","room_connection_controls","lobby_snapshot_v1","personal_hero_collection_phase1","personal_hero_collection_phase2"])await db.exec(sql(n));
 const fp=(await q("select md5(pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)) run,md5(pg_get_functiondef('student_identity_private.linked_room_request(text,jsonb)'::regprocedure)) linked")).run;
 console.log("Predecessor engine fingerprint",fp);
 await db.exec("create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'is_anonymous',current_setting('test.anonymous',true))$$");
 for(const [u,s] of sessions){await db.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await role(teacher);
 const quiz={id:quizId,title:"Synthetic private fixture",questions:[{kind:"Multiple choice",text:"Synthetic",seconds:30,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"]}]};
 await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[quizId,JSON.stringify(quiz)]);
 for(const [cl,name] of [[A,"Science"],[B,"History"],[C,"Foreign class"]]){
  await room("roster",{id:cl,name,students:[{id:"s1",name:"Private learner"}],pins:[{id:"s1",name:"Private learner",pin:"123456"}]});
  rooms.set(cl,await room("host",{classId:cl,quiz}));
 }
 await admin();
 for(const [cl,u] of [[A,learner],[B,learner],[C,foreign]]){const v=await q("insert into student_identity_private.links(owner,class_id,student,user_id,state,blocked,verified_at) values($1,$2,'s1',$3,'active',false,now()) returning id",[teacher,cl,u]);links.set(cl,v.id);}
 await db.query("update desk_pins set xp=540,coins=95,unlocked=array['dragon'],inventory=array['peace-dove'] where class_id=$1",[A]);
 await db.query("update desk_pins set xp=280,coins=60 where class_id=$1",[B]);
 await db.query("update desk_pins set xp=999,coins=999 where class_id=$1",[C]);
 await db.query("insert into quest_rewards_private.wallets(user_id,xp,coins,unlocked) values($1,420,45,array['owl'])",[learner]);
 await role(learner);await rpc("quest_hero_collection_manage","read",{});eq((await rpc("quest_hero_collection_manage","save",{expectedAccount:learner,hero:"dragon",gear:{pet:"peace-dove"}})).ok,true);
 await admin();const aBefore=await wallet(A),bBefore=await wallet(B),cBefore=await wallet(C);
 const fnQuery="select md5(string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),'' order by p.oid)) hash from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','classroom_private','student_identity_private','quest_rewards_private','quest_private','hero_collection_private') and p.proname not in ('run','linked_room_request','hero_owned','personal_gear','safe_class_look','journey','play','quest_hero_journey','quest_hero_play') and p.prokind='f'";
 const beforeFns=await q(fnQuery);
 const mig=sql("unified_hero_vault");await db.exec(mig.replace(/commit;\s*$/i,"rollback;"));eq((await q("select md5(pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)) run")).run,fp);await db.exec(mig);eq(await q(fnQuery),beforeFns);
 eq((await q("select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='hero_collection_private' and c.relname in ('play_settings','class_defaults') and c.relrowsecurity")).n,2);
 eq((await q("select has_table_privilege('authenticated','hero_collection_private.class_defaults','select') a,has_table_privilege('anon','hero_collection_private.class_defaults','select') b")).a,false);
 eq((await q("select has_table_privilege('authenticated','hero_collection_private.class_defaults','select') a,has_table_privilege('anon','hero_collection_private.class_defaults','select') b")).b,false);
 eq((await q("select has_function_privilege('anon','public.quest_hero_play(text,jsonb)','execute') p")).p,false);
 await role(learner);const j=await journey();eq(j.account,learner);eq(j.journey.xp,1240);eq(j.journey.level,7);eq(j.classes.map(x=>x.label).sort(),["History","Science"]);eq(j.classes.map(x=>x.coins).sort(),[60,95]);eq(j.public.coins,45);eq(j.default,{hero:"dragon",gear:{pet:"peace-dove"}});yes(!JSON.stringify(j).includes("Private learner"));
 const pub=await play("read",{context:"public"});eq(pub.mainEligible,false);eq(pub.mainHero,null);eq(pub.selected,"fox");yes(!pub.eligible.includes("dragon"));yes(pub.eligible.includes("owl"));yes(!JSON.stringify(pub).includes("peace-dove"));yes(!JSON.stringify(pub).includes("Science"));
 const solo=await play("read",{context:"solo"});eq(solo.mainHero,"dragon");eq(solo.gear,{pet:"peace-dove"});yes(solo.eligible.includes("dragon"));yes(!JSON.stringify(solo).includes("Science"));
 const cl=await play("read",ctx(B));eq(cl.mainHero,"dragon");eq(cl.selected,"dragon");eq(cl.gear,{pet:"peace-dove"});yes(cl.eligible.includes("dragon"));yes(cl.eligible.includes("owl"));
 yes((await play("read",ctx(C))).error);yes((await play("set_class",{...ctx(B),hero:"bear"})).error);yes((await play("set_main",{context:"public",hero:"dragon"})).error);yes((await play("set_main",{context:"public",hero:"owl",expectedAccount:foreign})).error);
 eq((await play("set_class",{...ctx(B),hero:"owl"})).classHero,"owl");eq((await play("read",ctx(A))).classHero,null);eq((await play("read",ctx(B))).selected,"owl");eq((await play("clear_class",ctx(B))).selected,"dragon");
 yes((await join(B,"bear")).error);
 const admitted=await join(B,"dragon");eq(admitted.ok,true);
 await admin();const seat=await lookup(B);eq(seat.look,{characterId:"dragon",color:"blue",item:"none",rewards:"peace-dove"});eq(seat.personal_hero,true);eq(await wallet(A),aBefore);eq(await wallet(B),bBefore);eq(await wallet(C),cBefore);
 await role(learner);const replay=await join(B,"owl");eq(replay.seatId,admitted.seatId);
 const state=await linked("state",{code:rooms.get(B),linkId:links.get(B)});const self=state.board.find(x=>x.id===state.mine);eq(self.look.characterId,"dragon");eq(self.look.rewards,"peace-dove");eq(self.look.personalSnapshot,true);
 yes((await linked("equip",{code:rooms.get(B),linkId:links.get(B),look:canonical("fox")})).error);
 eq((await play("set_main",{context:"public",hero:"owl"})).mainHero,"owl");eq((await journey()).default,{hero:"owl",gear:{pet:"peace-dove"}});eq((await linked("state",{code:rooms.get(B),linkId:links.get(B)})).board[0].look.characterId,"dragon");
 await admin();await db.query("insert into quest_rewards_private.wallets(user_id,xp,coins,unlocked) values($1,20,5,array['bear'])",[foreign]);
 await role(foreign);eq((await play("set_main",{context:"public",hero:"bear"})).mainHero,"bear");eq((await journey()).default,{hero:"bear",gear:{}});yes((await join(B,"fox")).error);eq((await journey()).classes.map(x=>x.label),["Foreign class"]);yes((await play("read",ctx(A))).error);
 await assert.rejects(q("select * from hero_collection_private.class_defaults"));checks++;
 await role();await assert.rejects(journey());checks++;await assert.rejects(play("read",{context:"public"}));checks++;
 await role(learner,true);yes((await journey()).error);yes((await play("read",{context:"public"})).error);
 await role(learner,false,crypto.randomUUID());yes((await play("read",{context:"public"})).error);
 await admin();await db.query("update student_identity_private.links set state='revoked',blocked=true,revoked_at=now() where class_id=$1",[B]);
 await role(learner);yes((await play("read",ctx(B))).error);yes((await join(B,"owl")).error);eq((await journey()).classes.map(x=>x.label),["Science"]);
 await admin();eq((await lookup(B)).look.characterId,"dragon");
 // Existing legacy PIN join unchanged for independent room and protected snapshot cannot be overridden by old seat token.
 await role();const legacy=await room("join",{code:rooms.get(A),student:"s1",pin:"123456",name:"Legacy",look:canonical("fox"),restore:false});yes(typeof legacy==="string");
 const legacyState=await room("state",{code:rooms.get(A),token:legacy});eq(legacyState.board[0].look.characterId,"fox");yes(!legacyState.board[0].look.personalSnapshot);
 await admin();const rollback=readFileSync("supabase/rollback/unified_hero_vault.sql","utf8");await db.exec(rollback);
 await role(learner);await assert.rejects(play("read",{context:"public"}));checks++;await assert.rejects(journey());checks++;
 await admin();eq((await lookup(B)).look.characterId,"dragon");eq(await wallet(A),aBefore);eq(await wallet(B),bBefore);eq(await wallet(C),cBefore);
 console.log("PASS "+checks+" isolated checks: verified private aggregate, separate wallets, public safe allowlist, guest/foreign/revoked access denial, class override/inherit, own premium from another linked wallet, immutable new seat and reconnect, legacy compatibility, safe disable rollback.");
}finally{await db.close();}
