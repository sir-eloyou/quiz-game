import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixture} from "./quest-fixture.mjs";
const {db,owner,member,reviewer,id,classId,source,share,as,sql,run}=await fixture();
const read=n=>readFileSync("supabase/review/"+n+".sql","utf8");
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=x=>{assert.ok(x);checks++},deny=async p=>{await assert.rejects(p);checks++};
const reset=()=>db.exec("reset role"),query=async (n,op,args)=>(await db.query("select public."+n+"($1,$2) v",[op,JSON.stringify(args)])).rows[0].v;
try{
 const pending=await share("pending");await as(reviewer);await run("approve",{code:pending});
 await reset();await db.exec(sql("20261231120000_quest_matches"));await db.exec(sql("20270110120000_owner_review"));await db.exec(read("owner_report_status"));await db.exec(read("master_admin_reports"));
 const privateId=crypto.randomUUID(),classQuizId=crypto.randomUUID();
 await as(owner);for(const [qid,title] of [[privateId,"Private practice"],[classQuizId,"Class practice"]])await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[qid,JSON.stringify({...source,id:qid,title})]);
 const make=(qid,title,access)=>run("share",{id:qid,source:{...source,id:qid,title},questions:source.questions,classId,access,guests:access==="link"});
 const privateCode=await make(privateId,"Private practice","link"),classCode=await make(classQuizId,"Class practice","class");const invite=await run("invite",{classId});
 await as(member);await run("join",{code:invite});await run("report",{code:pending});
 await as(null);const original=await run("open",{code:pending});eq(original.questions.length,1);eq(await run("submit",{code:pending,answers:[["rain"]]}),{points:1000,total:1000,guest:true});
 await reset();const fp=async()=>(await db.query("select md5(string_agg(to_jsonb(x)::text,'' order by code)) editions,(select count(*)::int from quest_private.attempts) attempts,(select count(*)::int from quest_private.reports) reports from quest_private.editions x")).rows[0];
 const before=await fp();const oldFn=(await db.query("select md5(pg_get_functiondef('public.quest_match(text,jsonb)'::regprocedure)) match,proacl::text grants from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure")).rows[0];
 await db.exec(read("public_match_only").replace(/commit;\s*$/i,"rollback;"));eq(await fp(),before);
 await db.exec(read("public_match_only"));eq(await fp(),before);eq((await db.query("select md5(pg_get_functiondef('public.quest_match(text,jsonb)'::regprocedure)) match,proacl::text grants from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure")).rows[0],oldFn);
 for(const uid of [null,member,owner,reviewer]){await as(uid);const v=await run("open",{code:pending});eq(v.questions,[]);eq(v.count,1);eq(v.access,"public");yes(!JSON.stringify(v).includes("rain")&&!JSON.stringify(v).includes("What falls"));await deny(run("submit",{code:pending,answers:[["rain"]]}));}
 await as(null);eq((await run("open",{code:privateCode})).questions.length,1);eq((await run("submit",{code:privateCode,answers:[["rain"]]})).points,1000);await deny(run("open",{code:classCode}));await deny(run("submit",{code:classCode,answers:[["rain"]]}));
 const join={code:pending,token:crypto.randomUUID(),mode:"classic",nickname:"Sunny Owl",hero:"fox"};eq((await query("quest_match","find",join)).phase,"waiting");
 await as(member);eq((await run("open",{code:classCode})).questions.length,1);eq((await run("submit",{code:classCode,answers:[["rain"]]})).points,1000);eq((await run("library")).some(v=>v.code===pending),true);
 await as(reviewer);const queue=await run("queue");yes(queue.some(v=>v.code===pending&&v.questions[0].key[0]==="rain"));await run("approve",{code:pending});
 await reset();const after=await fp();eq(after.attempts,before.attempts+2);eq(after.reports,before.reports);eq(after.editions,before.editions);
 await db.exec(readFileSync("supabase/rollback/public_match_only.sql","utf8"));await as(null);eq((await run("open",{code:pending})).questions.length,1);
 console.log("PASS "+checks+" public match-only checks: direct anonymous/account/admin scoring blocked, no prompt or key exposure, private and class practice intact, real matchmaking admitted, independent reviewer still sees authorized preview, reports/attempts preserved, exact reversible migration.");
}finally{await db.close()}
