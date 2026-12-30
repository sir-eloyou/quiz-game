import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
const db=await connectionFixture(),q=async(sql,p=[]) => (await db.query(sql,p)).rows[0],sql=n=>readFileSync("supabase/review/"+n+".sql","utf8");
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=v=>{assert.ok(v);checks++},deny=async(p,pattern)=>{await assert.rejects(p,pattern);checks++};
const [creator,reviewer,master,viewer,quiz,otherQuiz,privateQuiz,clazz]=Array.from({length:8},()=>crypto.randomUUID());
const session=new Map([creator,reviewer,master,viewer].map(u=>[u,crypto.randomUUID()]));let current;
const admin=()=>db.exec("reset role"),role=async(u,anon=false,s=session.get(u))=>{await admin();await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false),set_config('test.anonymous',$3,false)",[u||"",s||"",String(anon)]);await db.exec("set role "+(u?"authenticated":"anon"));current=u;};
const run=async(op,args={})=>(await q("select public.quest_access($1,$2) v",[op,JSON.stringify(args)])).v;
const rpc=async(n,args)=>(await q("select public."+n+"($1) v",[args])).v;
const pub=id=>rpc("quest_public_study_guide",id),avail=ids=>rpc("quest_public_study_guides",ids),review=id=>rpc("quest_review_study_guide",id);
const original={overview:"Take time to consider new ideas and reflect on their meaning.",readings:[{label:"Official reading",url:"https://www.churchofjesuschrist.org/study/scriptures/nt/matt/2?lang=eng"}],reflection:["How can you apply this principle in your daily life?"]};
const questions=[{kind:"Type answer",text:"What falls from clouds?",key:["rain"],options:[],note:"Private answer note",seconds:30,points:1000}];
const source=(id,title,studyGuide)=>({id,title,questions,...(studyGuide===undefined?{}:{studyGuide})});
async function save(doc){await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2) on conflict(owner,id) do update set data=excluded.data",[doc.id,JSON.stringify(doc)]);}
const share=(doc,access="pending")=>run("share",{id:doc.id,source:doc,questions:doc.questions,classId:clazz,access,guests:access==="link"});
const beforeFns=()=>q("select md5(string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),'' order by p.oid)) h from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','quest_private','student_identity_private','classroom_private') and p.prokind='f' and p.proname not in ('clean_guide_text','clean_edition_study_guide','snapshot_edition_study_guide','prevent_study_guide_update','quest_public_study_guides','quest_public_study_guide','quest_review_study_guide')");
try{
 await db.exec("alter table auth.users add column email text,add column is_anonymous boolean default false");
 await db.exec("create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'is_anonymous',current_setting('test.anonymous',true))$$");
 for(const [u,s] of session){await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[u,u+"@example.test"]);await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[s,u]);}
 await db.query("insert into quest_private.reviewers values($1),($2)",[reviewer,master]);await db.query("insert into quest_private.owner_admin(member) values($1)",[master]);
 for(const n of ["owner_report_status","master_admin_reports","master_admin_roles","quiz_navigation_views","public_match_only","report_explanations"])await db.exec(sql(n));
 const fn=await beforeFns();const migration=sql("edition_study_guides");
 await db.exec(migration.replace(/commit;\s*$/i,"rollback;"));eq(await beforeFns(),fn);
 await db.exec(migration);eq(await beforeFns(),fn);eq((await q("select has_table_privilege('anon','quest_private.edition_study_guides','select') a,has_table_privilege('authenticated','quest_private.edition_study_guides','select') b")).a,false);eq((await q("select has_table_privilege('authenticated','quest_private.edition_study_guides','select') a")).a,false);
 await role(creator);let doc=source(quiz,"Synthetic study quiz",original);await save(doc);
 eq(await pub(quiz),null);const pending=await share(doc);eq(await pub(pending),null);eq(await avail([pending]),[]);await deny(review(pending));
 await role();await deny(review(pending));eq(await pub(pending),null);eq(await avail([pending]),[]);
 await role(viewer);await deny(review(pending));eq(await pub(pending),null);
 await role(reviewer,false,crypto.randomUUID());await deny(review(pending));
 await role(reviewer);const snap=await review(pending);eq(snap.overview,original.overview);eq(Object.keys(snap).sort(),["id","overview","readings","reflection","title"]);yes(!JSON.stringify(snap).includes("rain")&&!JSON.stringify(snap).includes("Private answer note"));
 eq(await run("approve",{code:pending}),true);await role();eq(await pub(pending),snap);eq(await avail([pending]),[pending]);const open=await run("open",{code:pending});eq(open.questions,[]);yes(!JSON.stringify(open).includes("rain"));
 await role(viewer);await deny(run("report",{code:pending}));eq(await run("report",{code:pending,reason:"misleading_content",explanation:"An example needs a clearer source citation."}),true);await role(reviewer);const statements=(await q("select public.quest_report_statements('active',$1) v",[JSON.stringify({code:pending})])).v;eq(statements.length,1);eq(statements[0].explanation,"An example needs a clearer source citation.");eq(await run("approve",{code:pending}),true);await role();yes(!JSON.stringify(await pub(pending)).includes("source citation"));
 await role(creator);doc=source(quiz,"Synthetic study quiz",{...original,overview:"Updated lesson reading and personal reflection without changing prior publication."});await save(doc);
 await role();eq((await pub(pending)).overview,original.overview);
 await role(creator);const revised=await share(doc);await role();eq(await pub(revised),null);eq((await pub(pending)).overview,original.overview);
 await role(master);eq((await review(revised)).overview,doc.studyGuide.overview);await role(reviewer);eq(await run("approve",{code:revised}),true);await role();eq(await pub(pending),null);eq((await pub(revised)).overview,doc.studyGuide.overview);eq(await avail([pending,revised]),[revised]);
 await role(creator);
 const invalid=[
 {...original,overview:"<script>alert(1)</script>"},
 {...original,overview:"What falls from clouds? This copies the quiz question."},
 {...original,readings:[{label:"Link",url:"javascript:alert(1)"}]},
 {...original,readings:[{label:"Link",url:"https://127.0.0.1/secret"}]},
 {...original,readings:[{label:"Link",url:"https://localhost.local/private"}]},
 {...original,readings:[{label:"Link",url:"https://user@churchofjesuschrist.org/path"}]},
 {...original,readings:[{label:"Link",url:"https://churchofjesuschrist.org:443/"}]},
 {...original,readings:[{label:"Link",url:"https://evil.example.com\\@churchofjesuschrist.org/"}]},
 {...original,readings:[{label:"Link",url:"http://churchofjesuschrist.org/"}]},
 {...original,readings:[original.readings[0],original.readings[0]]},
 {...original,reflection:["tiny"]},{...original,reflection:[original.reflection[0],original.reflection[0].toUpperCase()]},
 {...original,answers:["rain"]},{...original,overview:"a".repeat(1001)}
 ];for(const g of invalid){const invalidDoc=source(quiz,"Synthetic study quiz",g);await save(invalidDoc);await deny(share(invalidDoc));}
 await role();eq((await pub(revised)).id,revised);eq(await avail([revised]),[revised]);
 await role(creator);const generic=source(otherQuiz,"Generic science quiz");await save(generic);const noGuide=await share(generic);await role(reviewer);eq(await review(noGuide),null);await run("approve",{code:noGuide});await role();eq(await pub(noGuide),null);eq(await avail([noGuide,revised]),[revised]);
 await role(creator);const priv=source(privateQuiz,"Private quiz with draft",original);await save(priv);const privateEdition=await share(priv,"link");await role();eq(await pub(privateEdition),null);eq((await run("open",{code:privateEdition})).questions.length,1);eq((await run("submit",{code:privateEdition,answers:[["rain"]]})).points,1000);
 await role(creator);await db.query("insert into desk_docs(id,kind,data) values($1,'class',$2)",[clazz,JSON.stringify({id:clazz,name:"Synthetic class",students:[]})]);const invite=await run("invite",{classId:clazz});const classEdition=await share(priv,"class");await role(viewer);await run("join",{code:invite});eq((await run("open",{code:classEdition})).questions.length,1);eq(await pub(classEdition),null);
 await role(reviewer);let own=source(quiz,"Reviewer own pending",original);await save(own);const ownPending=await share(own);await deny(review(ownPending));await role(master);eq((await review(ownPending)).overview,original.overview);
 const masterDoc=source(otherQuiz,"Master own quiz",original);await save(masterDoc);const masterPending=await share(masterDoc);eq((await review(masterPending)).overview,original.overview);const self=await q("select public.quest_owner_review('publish',$1) v",[JSON.stringify({code:masterPending,reason:"Reviewed questions and guide"})]);eq(self.v,true);
 await role();eq((await pub(masterPending)).overview,original.overview);await deny(avail(Array.from({length:101},()=>crypto.randomUUID())));await deny(db.query("select * from quest_private.edition_study_guides"));
 await admin();await deny(db.query("update quest_private.edition_study_guides set guide=guide where edition=$1",[revised]),/immutable/);
 await role(creator);await db.query("update desk_docs set data=data||'{\"archived\":true}'::jsonb where id=$1",[quiz]);await role();eq(await pub(revised),null);eq(await avail([revised]),[]);
 await admin();eq(await beforeFns(),fn);await db.exec(readFileSync("supabase/rollback/disable_edition_study_guides.sql","utf8"));await role();await deny(pub(masterPending));checks++;await admin();yes((await q("select count(*)::int n from quest_private.edition_study_guides")).n>=4);
 console.log("PASS "+checks+" isolated Study Guide checks: private drafts, immutable edition snapshots, public-only access, verified reviewer, existing private/class practice, generic optional, no prompt/key exposure, strict field validation, rollback retention.");
}finally{await db.close()}
