import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
const db=await connectionFixture(),q=async(sql,p=[]) => (await db.query(sql,p)).rows[0],sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
const [master,student,reviewer,foreign,aa,bb,cc,dd,quiz]=Array.from({length:9},()=>crypto.randomUUID());
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=a=>{assert.ok(a);checks++};
const session=new Map([master,student,reviewer,foreign].map(u=>[u,crypto.randomUUID()]));
const admin=()=>db.exec("reset role"),role=async(u,anon=false,s=session.get(u))=>{await admin();await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false),set_config('test.anonymous',$3,false)",[u||"",s||"",String(anon)]);await db.exec("set role "+(u?"authenticated":"anon"));};
const rpc=async(n)=>(await q("select public."+n+"() v")).v;
const classRPC=async(id,name)=>(await q("select public.classroom('roster',$1) v",[JSON.stringify({id,name,students:[{id:"001",name:"Synthetic learner"}],pins:[{id:"001",name:"Synthetic learner",pin:"123456"}]})])).v;
try{
 await db.exec("create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'is_anonymous',current_setting('test.anonymous',true))$$");
 for(const [u,s] of session){await db.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[u]);await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await db.query("insert into quest_private.reviewers values($1),($2)",[master,reviewer]);await db.query("insert into quest_private.owner_admin(member) values($1)",[master]);
 await role(master);await classRPC(aa,"Science");await classRPC(bb,"History");await classRPC(dd,"Archived");
 await role(foreign);await classRPC(cc,"Science");await admin();
 for(const [o,c] of [[master,aa],[master,bb],[master,dd],[foreign,cc]])await db.query("insert into quest_private.members(owner,class_id,member) values($1,$2,$3)",[o,c,student]);
 for(const [o,c] of [[master,aa],[master,dd],[foreign,cc]])await db.query("insert into student_identity_private.links(owner,class_id,student,user_id,state,blocked,verified_at) values($1,$2,'001',$3,'active',false,now())",[o,c,student]);
 await db.query("update desk_docs set data=data||'{\"archived\":true}'::jsonb where owner=$1 and id=$2",[master,dd]);
 const data={id:quiz,title:"Synthetic public",questions:[{kind:"Type answer",text:"Synthetic question",key:["a"],options:[],seconds:30,points:1000}]};
 for(const o of [master,foreign]){await db.query("insert into desk_docs(owner,id,kind,data) values($1,$2,'quiz',$3)",[o,quiz,JSON.stringify(data)]);for(const access of ["public","pending","revoked","link"])await db.query("insert into quest_private.editions(owner,quiz_id,title,questions,access,guests) values($1,$2,$3,$4,$5,false)",[o,quiz,data.title,JSON.stringify(data.questions),access]);}
 const fp=()=>q("select (select md5(string_agg(to_jsonb(x)::text,'' order by owner,class_id,member)) from quest_private.members x) m,(select md5(string_agg(to_jsonb(x)::text,'' order by id)) from student_identity_private.links x) l,(select md5(string_agg(to_jsonb(x)::text,'' order by code)) from quest_private.editions x) e,(select md5(string_agg(to_jsonb(x)::text,'' order by owner,class_id,student)) from desk_pins x) p");
 const before=await fp();
 await db.exec(sql("quiz_navigation_views").replace(/commit;\s*$/i,"rollback;"));eq(await fp(),before);
 await db.exec(sql("quiz_navigation_views"));
 await role(master);eq(await rpc("quest_moderation_role"),"master");const own=await rpc("quest_my_public_editions");eq(own.length,2);eq(own.map(x=>x.access).sort(),["pending","public"]);yes(!JSON.stringify(own).includes("questions"));yes(!JSON.stringify(own).includes("guestCount"));
 await role(reviewer);eq(await rpc("quest_moderation_role"),"reviewer");eq(await rpc("quest_my_public_editions"),[]);
 await role(student);eq(await rpc("quest_moderation_role"),null);const list=await rpc("quest_my_class_access");eq(list.length,3);eq(list.filter(x=>x.name==="Science").length,2);eq(list.filter(x=>x.linkId).length,2);eq(list.filter(x=>x.joined).length,3);eq(list.find(x=>x.classId===bb).linkId,null);eq(new Set(list.map(x=>x.key)).size,3);yes(!JSON.stringify(list).includes(master));yes(!JSON.stringify(list).includes("123456"));yes(!JSON.stringify(list).includes("Archived"));
 await role(foreign);eq(await rpc("quest_my_class_access"),[]);eq((await rpc("quest_my_public_editions")).length,2);
 await role(master,false,crypto.randomUUID());eq(await rpc("quest_moderation_role"),null);
 await role(student,true);await assert.rejects(rpc("quest_my_class_access"));checks++;await assert.rejects(rpc("quest_my_public_editions"));checks++;
 await role();for(const n of ["quest_my_class_access","quest_my_public_editions","quest_moderation_role"]){await assert.rejects(rpc(n));checks++;}
 await admin();eq(await fp(),before);await db.query("delete from quest_private.reviewers where member=$1",[reviewer]);await role(reviewer);eq(await rpc("quest_moderation_role"),null);
 await admin();await db.query("update student_identity_private.links set state='revoked',blocked=true,revoked_at=now() where class_id=$1",[aa]);await role(student);eq((await rpc("quest_my_class_access")).find(x=>x.classId===aa).linkId,null);
 await admin();await db.exec(readFileSync("supabase/rollback/disable_quiz_navigation_views.sql","utf8"));await role(student);await assert.rejects(rpc("quest_my_class_access"));checks++;
 console.log("PASS "+checks+" isolated navigation checks: verified roles, revoked roles, class union and privacy, own editions, anonymous denial, rollback and zero writes.");
}finally{await db.close()}
