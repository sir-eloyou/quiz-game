import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
import {SHOP_ITEMS} from "../src/lib/shopCatalog.ts";
const db=await connectionFixture(),q=async(sql,args=[]) => (await db.query(sql,args)).rows[0];
const [teacher,learner,foreign,classId,otherClass,quizId]=Array.from({length:6},()=>crypto.randomUUID());
const sessions=new Map([teacher,learner,foreign].map(u=>[u,crypto.randomUUID()]));
const role=async(u)=>{await db.exec("reset role");await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false)",[u||"",u?sessions.get(u):""]);await db.exec("set role "+(u?"authenticated":"anon"));};
const admin=()=>db.exec("reset role");
const rpc=async(name,op,args)=>(await q("select public."+name+"($1,$2) as v",[op,JSON.stringify(args)])).v;
const room=(op,args)=>rpc("classroom",op,args),identity=(op,args)=>rpc("quest_student_identity",op,args),reward=(op,args)=>rpc("quest_linked_rewards",op,args);
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=a=>{assert.ok(a);checks++};
const mig=readFileSync("supabase/review/expanded_hero_shop.sql","utf8");
const snapshot=()=>q("select md5(pg_get_functiondef('classroom_private.student_progress_core(public.desk_pins,text,jsonb,jsonb)'::regprocedure)) core,md5(pg_get_functiondef('student_identity_private.linked_rewards_request(text,jsonb)'::regprocedure)) linked");
try{
 const before=await snapshot();
 await db.exec(mig.replace(/commit;\s*$/i,"rollback;"));eq(await snapshot(),before);
 await db.exec(mig);const after=await snapshot();yes(after.core!==before.core&&after.linked!==before.linked);
 await db.exec(mig);eq(await snapshot(),after);
 for(const [u,s] of sessions){await db.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await role(teacher);
 const student=[{id:"01",name:"Synthetic learner",pin:"123456"},{id:"02",name:"Synthetic legacy",pin:"987654"}];
 for(const c of [classId,otherClass])await room("roster",{id:c,name:"Synthetic class",students:student.map(({id,name})=>({id,name})),pins:student});
 const quiz={id:quizId,title:"Synthetic shop lesson",questions:[{kind:"Multiple choice",text:"Synthetic question",seconds:30,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"]}]};
 await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[quizId,JSON.stringify(quiz)]);
 const code=await room("host",{classId,quiz}),joinCode=(await identity("teacher_code",{classId})).code;
 await role(learner);const linkId=(await identity("link",{code:joinCode,student:"01",pin:"123456"})).id;yes(linkId);
 await admin();await db.query("update public.desk_pins set coins=1000 where owner=$1 and class_id=$2",[teacher,classId]);
 await role(learner);let balance=1000;
 for(const item of SHOP_ITEMS){
  let before=await reward("read",{linkId});
  if(before.error){yes(/Please wait/.test(before.error));await admin();await db.exec("update student_identity_private.limits set until_at=clock_timestamp()-interval '1 minute' where bucket like 'rewards:%'");await role(learner);before=await reward("read",{linkId});}
  eq(before.coins,balance);
  const bought=await reward("buy",{linkId,item:item.id});balance-=item.amount;
  eq(bought.coins,balance);yes(bought.inventory.includes(item.id));eq(bought.gear[item.slot],item.id);
  const replay=await reward("buy",{linkId,item:item.id});eq(replay.coins,balance);eq(replay.inventory.filter(x=>x===item.id).length,1);
  const removed=await reward("remove",{linkId,item:item.id});eq(removed.coins,balance);yes(!removed.gear[item.slot]);
  const worn=await reward("wear",{linkId,item:item.id});eq(worn.coins,balance);eq(worn.gear[item.slot],item.id);
 }
 const read=await reward("read",{linkId});eq(read.inventory.length,17);eq(read.coins,balance);
 eq((await reward("buy",{linkId,item:"invalid"})).error!==undefined,true);
 eq((await reward("buy",{linkId,item:"puff",amount:0})).error!==undefined,true);
 await role(foreign);yes((await reward("read",{linkId})).error);yes((await reward("buy",{linkId,item:"puff"})).error);
 await role();await assert.rejects(reward("read",{linkId}));checks++;
 const legacyBefore=await room("progress",{code,student:"02",pin:"987654"});
 for(const item of SHOP_ITEMS){const bought=await room("progress",{code,student:"02",pin:"987654",action:"buy",item:item.id});yes(bought.inventory.includes(item.id));eq(bought.gear[item.slot],item.id);}
 const legacy=await room("progress",{code,student:"02",pin:"987654"});eq(legacy.inventory.length,17);eq(legacy.coins,legacyBefore.coins-SHOP_ITEMS.reduce((n,i)=>n+i.amount,0));
 await admin();eq((await q("select count(*)::int as n from desk_pins where class_id=$1 and coins=0 and cardinality(inventory)=0",[otherClass])).n,2);
 await db.query("update desk_pins set coins=0 where owner=$1 and class_id=$2 and student='01'",[teacher,classId]);
 await db.query("update desk_pins set inventory=array_remove(inventory,'peace-dove') where owner=$1 and class_id=$2 and student='01'",[teacher,classId]);
 await role(learner);yes((await reward("buy",{linkId,item:"peace-dove"})).error);yes((await reward("wear",{linkId,item:"peace-dove"})).error);
 await admin();eq((await q("select has_function_privilege('authenticated','classroom_private.student_progress_core(public.desk_pins,text,jsonb,jsonb)','execute') p")).p,false);
 console.log("PASS "+checks+" isolated SQL checks: rollback, reapply, 17 linked and manual PIN purchases, replay, remove/equip, reload, foreign/anonymous access, client price denial, insufficient balance, class isolation, private function grants");
}finally{await db.close();}
