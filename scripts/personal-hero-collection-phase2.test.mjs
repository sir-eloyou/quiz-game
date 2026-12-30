import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
import {SHOP_ITEMS} from "../src/lib/shopCatalog.ts";
const db=await connectionFixture(),q=async(sql,args=[]) => (await db.query(sql,args)).rows[0],sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=v=>{assert.ok(v);checks++};
const [teacher,learner,foreign,A,B,C,D,E]=Array.from({length:8},()=>crypto.randomUUID());
const sessions=new Map([teacher,learner,foreign].map(u=>[u,crypto.randomUUID()]));
const links=new Map();
let currentUser=null;const admin=()=>db.exec("reset role");
const role=async(u,anonymous=false,session=sessions.get(u))=>{await admin();await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false),set_config('test.anonymous',$3,false)",[u||"",session||"",String(anonymous)]);await db.exec("set role "+(u?"authenticated":"anon"));currentUser=u;};
const manage=async(op,args={})=>(await q("select public.quest_hero_collection_manage($1,$2) v",[op,JSON.stringify(op==="read"?args:{expectedAccount:currentUser,...args})])).v;
const buy=(cl,kind,sku)=>manage("buy",{linkId:links.get(cl),kind,sku});
const clearLimits=async()=>{await admin();await db.query("update hero_collection_private.refresh_limits set until_at=now()-interval '1 second'");};
const wallet=async(cl)=>(await q("select coins,unlocked,inventory,equipped,gear,xp,mission_claims from public.desk_pins where class_id=$1",[cl]));
const priorFunctions=async()=>q("select md5(string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),'' order by p.oid)) hash from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','classroom_private','student_identity_private','quest_rewards_private','quest_private','hero_collection_private') and p.proname not in ('quest_hero_collection_manage','manage','cosmetic_price') and p.prokind='f'");
const inactive=async(c)=>{await db.query("update student_identity_private.links set state='revoked',blocked=true,revoked_at=now() where class_id=$1",[c]);};
try{
 for(const n of ["expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards","personal_hero_collection_phase1"])await db.exec(sql(n));
 eq((await q("select md5(pg_get_functiondef('hero_collection_private.snapshot()'::regprocedure)) hash")).hash,"ef6775663ac6ea126d265b91028192d6");
 await db.exec("create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'email_confirmed_at','2026-01-01','is_anonymous',current_setting('test.anonymous',true))$$");
 for(const [u,s] of sessions){await db.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await role(teacher);
 for (const [cl,name] of [[A,"Science"],[B,"History"],[C,"Foreign class"],[D,"Revoked class"],[E,"Unlinked class"]]) await q("select public.classroom('roster',$1) v",[JSON.stringify({id:cl,name,students:[{id:"s1",name:"Private synthetic learner"}],pins:[{id:"s1",name:"Private synthetic learner",pin:"123456"}]})]);
 await admin();
 for(const [cl,uid,state,blocked] of [[A,learner,"active",false],[B,learner,"active",false],[C,foreign,"active",false],[D,learner,"revoked",true]]){
  const row=await q("insert into student_identity_private.links(owner,class_id,student,user_id,state,blocked,verified_at,revoked_at) values($1,$2,'s1',$3,$4,$5,now(),case when $4='revoked' then now() else null end) returning id",[teacher,cl,uid,state,blocked]);links.set(cl,row.id);
 }
 links.set(E,crypto.randomUUID());
 await db.query("update desk_pins set coins=200,inventory=array['peace-dove'],unlocked=array['dragon'] where class_id=$1",[A]);
 await db.query("update desk_pins set coins=200 where class_id=$1",[B]);
 await db.query("update desk_pins set coins=100,inventory=array['ember'] where class_id=$1",[C]);
 await db.query("update desk_pins set coins=100 where class_id=$1",[D]);await db.query("update desk_pins set coins=100 where class_id=$1",[E]);
 await db.query("insert into quest_rewards_private.wallets(user_id,coins,xp,unlocked) values($1,55,20,array['owl'])",[learner]);
 const beforeA=await wallet(A),beforeB=await wallet(B),beforeC=await wallet(C),beforeD=await wallet(D),beforeE=await wallet(E);
 const publicBefore=(await q("select to_jsonb(w) v from quest_rewards_private.wallets w where user_id=$1",[learner])).v,engine=await priorFunctions();
 const mig=sql("personal_hero_collection_phase2");await db.exec(mig.replace(/commit;\s*$/i,"rollback;"));eq(await priorFunctions(),engine);
 await db.exec(mig);await db.exec(mig);eq(await priorFunctions(),engine);
 for(const item of SHOP_ITEMS){const v=await q("select * from hero_collection_private.cosmetic_price($1)",[item.id]);eq(v,{slot:item.slot,price:item.amount});}
 await role(learner);let state=await manage("read");eq(state.account,learner);eq(state.classes.map(x=>x.label),["History","Science"]);eq(state.classes.every(x=>Object.keys(x).sort().join(",")==="coins,label,linkId"),true);eq(state.default,null);
 eq(state.items.map(x=>x.sku).sort(),["dragon","owl","peace-dove"]);
 eq(await buy(A,"cosmetic","peace-dove"),{ok:true,alreadyOwned:true,charged:0,coins:200});
 eq(await buy(B,"hero","dragon"),{ok:true,alreadyOwned:true,charged:0,coins:200});
 eq(await buy(B,"hero","owl"),{ok:true,alreadyOwned:true,charged:0,coins:200});
 eq(await buy(A,"cosmetic","lily-crown"),{ok:true,charged:35,coins:165});
 eq(await buy(B,"cosmetic","lily-crown"),{ok:true,alreadyOwned:true,charged:0,coins:200});
 eq(await buy(B,"hero","bear"),{ok:true,charged:30,coins:170});
 eq(await buy(A,"hero","bear"),{ok:true,alreadyOwned:true,charged:0,coins:165});
 yes((await buy(C,"cosmetic","puff")).error);yes((await buy(D,"cosmetic","puff")).error);yes((await buy(E,"cosmetic","puff")).error);
 yes((await manage("buy",{linkId:links.get(A),kind:"cosmetic",sku:"puff",price:0})).error);
 yes((await manage("buy",{linkId:links.get(A),kind:"cosmetic",sku:"puff",userId:foreign})).error);
 yes((await buy(A,"hero","fake")).error);yes((await buy(A,"hero","fox")).error);
 await clearLimits();await role(learner);
 const defaultValue={hero:"bear",gear:{pet:"peace-dove",hair:"lily-crown"}};
 eq(await manage("save",defaultValue),{ok:true,default:defaultValue});
 state=await manage("read");eq(state.default,defaultValue);
 yes((await manage("save",{hero:"deer",gear:{}})).error);
 yes((await manage("save",{hero:"fox",gear:{pet:"lily-crown"}})).error);
 yes((await manage("save",{hero:"fox",gear:{pet:"puff"}})).error);
 yes((await manage("save",{hero:"fox",gear:{pet:"peace-dove"},userId:foreign})).error);
 yes((await manage("save",{hero:"fox",gear:{},expectedAccount:foreign})).error);
 eq((await manage("read")).default,defaultValue);
 await admin();const afterA=await wallet(A),afterB=await wallet(B);
 eq(afterA,{...beforeA,coins:165,inventory:[...beforeA.inventory,"lily-crown"]});eq(afterB,{...beforeB,coins:170,unlocked:[...beforeB.unlocked,"bear"]});
 eq(await wallet(C),beforeC);eq(await wallet(D),beforeD);eq(await wallet(E),beforeE);
 eq((await q("select to_jsonb(w) v from quest_rewards_private.wallets w where user_id=$1",[learner])).v,publicBefore);
 eq(await priorFunctions(),engine);
 eq((await q("select count(*)::int n,sum(charged_coins)::int paid from hero_collection_private.purchase_events")).n,2);
 eq((await q("select sum(charged_coins)::int paid from hero_collection_private.purchase_events")).paid,65);
 await role(foreign);const foreignState=await manage("read");eq(foreignState.account,foreign);eq(foreignState.classes.map(x=>x.label),["Foreign class"]);eq(foreignState.default,null);yes((await buy(A,"cosmetic","puff")).error);yes((await manage("save",defaultValue)).error);
 await assert.rejects(q("select * from hero_collection_private.personal_defaults"));checks++;
 await assert.rejects(q("update hero_collection_private.personal_defaults set hero='fox'"));checks++;
 await assert.rejects(q("select * from hero_collection_private.receipts"));checks++;
 await assert.rejects(q("select * from hero_collection_private.purchase_events"));checks++;
 await role();await assert.rejects(manage("read"));checks++;
 await role(learner,true);yes((await manage("read")).error);
 await role(learner,false,crypto.randomUUID());yes((await manage("read")).error);
 await clearLimits();await admin();await inactive(A);await role(learner);yes((await buy(A,"cosmetic","puff")).error);
 eq((await manage("read")).default,defaultValue);eq((await manage("read")).classes.map(x=>x.label),["History"]);
 await admin();await db.query("update public.desk_pins set coins=1 where class_id=$1",[B]);await role(learner);yes((await buy(B,"cosmetic","puff")).error);await admin();eq((await wallet(B)).coins,1);
 // Revoke and reassign previously imported source: legacy wallet contains an old claimed SKU, no transfer or charge.
 await db.query("update student_identity_private.links set user_id=$1,state='active',blocked=false,revoked_at=null where class_id=$2",[foreign,A]);await clearLimits();await role(foreign);yes((await buy(A,"cosmetic","peace-dove")).error);await admin();eq((await wallet(A)).coins,165);
 // Simulated transaction interruption rolls back both receipt and debit.
 await clearLimits();await admin();await db.query("update desk_pins set coins=100 where class_id=$1",[B]);await role(learner);
 await db.exec("begin");eq(await buy(B,"cosmetic","puff"),{ok:true,charged:35,coins:65});await db.exec("rollback");
 await admin();eq((await wallet(B)).coins,100);eq((await q("select count(*)::int n from hero_collection_private.receipts where user_id=$1 and sku='puff'",[learner])).n,0);
 eq((await q("select count(*)::int n from hero_collection_private.purchase_events where sku='puff'")).n,0);
 await clearLimits();await role(learner);const replay=await Promise.all(Array.from({length:5},()=>buy(B,"cosmetic","puff")));eq(replay.reduce((sum,x)=>sum+(x.charged??0),0),35);await admin();eq((await wallet(B)).coins,65);
 // Existing legacy wallet sees source ownership, so its shop buy does not debit again.
 await role(learner);const legacy=(await q("select public.quest_linked_rewards('buy',$1) v",[JSON.stringify({linkId:links.get(B),item:"puff"})])).v;eq(legacy.coins,65);
 await admin();eq(await priorFunctions(),engine);
 await db.exec(readFileSync("supabase/rollback/personal_hero_collection_phase2.sql","utf8"));await role(learner);await assert.rejects(manage("read"));checks++;
 await admin();eq((await q("select hero from hero_collection_private.personal_defaults where user_id=$1",[learner])).hero,"bear");eq((await wallet(B)).coins,65);
 console.log("PASS "+checks+" isolated SQL checks: exact preceding migrations, 17 canonical prices, verified payer, cross-wallet replay, old shop replay, default ownership, session/revocation, invalid client input, rollback and unchanged unrelated wallets/functions.");
}finally{await db.close();}
