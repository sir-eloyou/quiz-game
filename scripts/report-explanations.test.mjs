import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectionFixture} from "./connection-fixture.mjs";
const db=await connectionFixture({deferPrivateLinkSunset:true});
const q=async(sql,p=[]) => (await db.query(sql,p)).rows[0], rows=async(sql,p=[]) => (await db.query(sql,p)).rows;
const read=n=>readFileSync("supabase/review/"+n+".sql","utf8");
const [master,reviewer,reporter,reporter2,creator,anonAccount,unverified,quiz]=Array.from({length:8},()=>crypto.randomUUID());
const actors=[master,reviewer,reporter,reporter2,creator,anonAccount,unverified];
const session=new Map(actors.map(u=>[u,crypto.randomUUID()]));
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++},yes=a=>{assert.ok(a);checks++},deny=async(p,match)=>{await assert.rejects(p,match);checks++};
const admin=()=>db.exec("reset role");
const role=async(u,anon=false,s=session.get(u))=>{await admin();await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false),set_config('test.anonymous',$3,false)",[u||"",s||"",String(anon)]);await db.exec("set role "+(u?"authenticated":"anon"));};
const rpc=async(n,op,args={})=>(await q("select public."+n+"($1,$2::jsonb) v",[op,JSON.stringify(args)])).v;
const access=(op,args)=>rpc("quest_access",op,args),masterReports=(op,args)=>rpc("quest_master_reports",op,args),ownerReview=(op,args)=>rpc("quest_owner_review",op,args),statements=(op,args)=>rpc("quest_report_statements",op,args),manage=(op,args)=>rpc("quest_manage_reviewers",op,args);
const report=(code,reason="incorrect_answer",explanation="The question has two possible correct answers.")=>access("report",{code,reason,explanation});
const openReports=(code)=>statements("active",{code});
const source={id:quiz,title:"Synthetic lesson",questions:[{kind:"Type answer",text:"Synthetic question",options:[],key:["private-answer"],seconds:20,points:1000}]};
const share=async(mode)=>access("share",{id:quiz,source,questions:source.questions,access:mode,guests:true});
const findReport=(inbox,code)=>inbox.reports.find(x=>x.code===code);
try{
 await db.exec("alter table auth.users add column email text,add column is_anonymous boolean not null default false");
 await db.exec("create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'is_anonymous',current_setting('test.anonymous',true))$$");
 for(const [i,u] of actors.entries()){
   await db.query("insert into auth.users(id,email,email_confirmed_at,is_anonymous) values($1,$2,$3,$4)",[u,"synthetic-"+i+"@example.invalid",u===unverified?null:new Date(),u===anonAccount]);
   await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[session.get(u),u]);
 }
 await db.query("insert into quest_private.reviewers(member) values($1),($2)",[master,reviewer]);
 await db.query("insert into quest_private.owner_admin(member) values($1)",[master]);
 await db.exec(read("owner_report_status"));await db.exec(read("master_admin_reports"));await db.exec(read("master_admin_roles"));await db.exec(read("public_match_only"));
 for(const owner of [master,creator,reviewer]){await role(owner);await db.query("insert into public.desk_docs(id,kind,data) values($1,'quiz',$2)",[quiz,JSON.stringify(source)]);}
 // A legacy no-statement report and old resolution exist before the migration, then reopen.
 await role(master);const own=await share("pending");await ownerReview("publish",{code:own,reason:"Synthetic verified publication"});
 await role(reporter);await access("report",{code:own});
 await role(master);let old=findReport(await masterReports("inbox"),own);eq(old.reportCount,1);eq(await masterReports("resolve",{code:own,snapshot:old.snapshot,response:"Legacy report reviewed."}),{resolved:1});
 const oldHistory=(await masterReports("inbox")).history[0].id;
 await role(reporter);await access("report",{code:own});
 await role(creator);const foreign=await share("pending");await role(reviewer);await access("approve",{code:foreign});
 await role(reviewer);const reviewerOwn=await share("pending");await role(master);await access("approve",{code:reviewerOwn});
 await admin();
 const dataBefore=await q("select (select md5(string_agg(row(owner,quiz_id,code,access,title,questions)::text,'' order by code)) from quest_private.editions) e,(select md5(string_agg(to_jsonb(d)::text,'' order by owner,id)) from public.desk_docs d) d,(select md5(string_agg(to_jsonb(p)::text,'' order by to_jsonb(p)::text)) from public.desk_pins p) p,(select md5(string_agg(to_jsonb(g)::text,'' order by to_jsonb(g)::text)) from public.desk_games g) g,(select md5(string_agg(row(report_id,edition,reporter,reported_at)::text,'' order by report_id)) from quest_private.reports) r");
 const oldBody=(await q("select md5(btrim(prosrc,E' \\n\\r\\t')) h from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure")).h;
 eq(oldBody,"cdae7f9a9ff63b69e6795a03ca025cc6");
 await db.exec(read("report_explanations").replace(/commit;\s*$/i,"rollback;"));
 eq((await q("select md5(btrim(prosrc,E' \\n\\r\\t')) h from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure")).h,oldBody);
 await db.exec(read("report_explanations"));
 eq((await q("select md5(btrim(prosrc,E' \\n\\r\\t')) h from pg_proc where oid='public.quest_access(text,jsonb)'::regprocedure")).h,"ebd2cc4bed59407b892966765efb17aa");
 // The newer link sunset uses submit_report. Install it after verifying the original migration.
 await db.exec(readFileSync("supabase/migrations/20270114120000_private_quiz_link_sunset.sql","utf8"));
 const dataAfter=await q("select (select md5(string_agg(row(owner,quiz_id,code,access,title,questions)::text,'' order by code)) from quest_private.editions) e,(select md5(string_agg(to_jsonb(d)::text,'' order by owner,id)) from public.desk_docs d) d,(select md5(string_agg(to_jsonb(p)::text,'' order by to_jsonb(p)::text)) from public.desk_pins p) p,(select md5(string_agg(to_jsonb(g)::text,'' order by to_jsonb(g)::text)) from public.desk_games g) g,(select md5(string_agg(row(report_id,edition,reporter,reported_at)::text,'' order by report_id)) from quest_private.reports) r");
 eq(dataAfter,dataBefore);
 // Public opens stay match-only and no new answer or question information leaks.
 await role();let open=await access("open",{code:own});eq(open.access,"public");eq(open.questions,[]);eq(open.count,1);yes(!JSON.stringify(open).includes("private-answer"));await deny(access("submit",{code:own,answers:[["private-answer"]]}),/Find Match/);
 await deny(report(own));await deny(openReports(own));
 // Verified live session + actual non-anon account checks, including forged/non-current sessions.
 await role(unverified);await deny(report(own),/verified account/);
 await role(anonAccount,true);await deny(report(own));
 await role(anonAccount,false);await deny(report(own),/verified account/);
 await role(reporter2,false,crypto.randomUUID());await deny(report(own),/verified account/);
 await role(reporter2);await deny(access("report",{code:own}),/reason/);
 for(const bad of [
  {code:own,reason:"",explanation:"valid synthetic explanation"},
  {code:own,reason:"fake",explanation:"valid synthetic explanation"},
  {code:own,reason:"incorrect_answer",explanation:"abc"},
  {code:own,reason:"incorrect_answer",explanation:"x".repeat(501)},
  {code:own,reason:"other",explanation:"       \n\t    "},
  {code:own,reason:"other",explanation:"<script>alert('x')</script>"},
  {code:own,reason:"other",explanation:"Contains a \u0007 control"},
  {code:own,reason:"other",explanation:"Email synthetic@example.invalid please"},
  {code:own,reason:"other",explanation:{text:"object is invalid"}},
  {code:own,reason:"other",explanation:"valid synthetic explanation",reporter:master}
 ])await deny(access("report",bad));
 await deny(db.exec("select * from quest_private.reports"));
 await deny(db.exec("select quest_private.submit_report(null,'{}')"));
 await deny(openReports(own));await deny(statements("history",{id:oldHistory}));
 // Duplicate older outstanding report retained and new report accepted with trimmed plain text.
 await role(reporter);eq(await report(own),true);
 await role(reporter2);eq(await report(own,"misleading_content","  \n A synthetic source appears inconsistent. \t "),true);
 eq(await report(own,"other","A duplicate must never replace the report."),true);
 await role(master);const active=await openReports(own);eq(active.length,2);
 for(const x of active){eq(Object.keys(x).sort(),["explanation","reason","reportId","reportedAt"]);yes(!JSON.stringify(x).includes(reporter));yes(!JSON.stringify(x).includes(reporter2));}
 eq(active.find(x=>x.reason===null).explanation,null);
 eq(active.find(x=>x.reason==="misleading_content").explanation,"A synthetic source appears inconsistent.");
 const oldItems=await statements("history",{id:oldHistory});eq(oldItems.length,1);eq(oldItems[0].reason,null);eq(oldItems[0].explanation,null);
 await deny(access("approve",{code:own}));await deny(access("reject",{code:own}));
 await deny(masterReports("resolve",{code:own,snapshot:old.snapshot,response:"Synthetic response"}));
 old=findReport(await masterReports("inbox"),own);
 eq(old.reportCount,2);
 await deny(masterReports("resolve",{code:own,snapshot:old.snapshot,response:""}));
 eq(await masterReports("resolve",{code:own,snapshot:old.snapshot,response:"Checked and corrected the source."}),{resolved:2});
 const newHistory=(await masterReports("inbox")).history.find(h=>h.response==="Checked and corrected the source.").id;
 eq(await openReports(own),[]);
 const audited=await statements("history",{id:newHistory});eq(audited.length,2);yes(audited.some(x=>x.explanation==="A synthetic source appears inconsistent."));
 await role(reporter2);eq(await report(own,"other","A new report can reopen a resolved edition."),true);
 await role(master);eq((await openReports(own)).length,1);await deny(masterReports("resolve",{code:own,snapshot:old.snapshot,response:"Stale response"}));
 // Old and new statement histories remain immutable after reporter-deletion cascading old raw reports.
 await admin();await deny(db.exec("update quest_private.report_resolution_items set explanation='changed text'"),/append-only/);
 await deny(db.exec("update quest_private.reports set explanation='changed text'"),/append-only/);
 await db.query("delete from auth.users where id=$1",[reporter2]);await role(master);eq(await statements("history",{id:newHistory}),audited);
 // Ordinary creator, independent reviewer, master roles and exact edition only.
 await role(reporter);eq(await report(foreign,"incorrect_answer","There may be two correct choices."),true);
 await role(creator);await deny(openReports(foreign));await deny(statements("history",{id:newHistory}));
 await role(reviewer);eq((await openReports(foreign)).length,1);await deny(openReports(reviewerOwn));await deny(statements("history",{id:newHistory}));
 await role(reporter);eq(await report(reviewerOwn,"other","The reviewer owns this published quiz."),true);
 await role(reviewer);await deny(openReports(reviewerOwn));await deny(access("approve",{code:reviewerOwn}));await deny(access("reject",{code:reviewerOwn}));
 eq(await access("approve",{code:foreign}),true);
 await role(master);const h=(await masterReports("inbox")).history.find(h=>h.code===foreign&&h.decision==="independent-dismissed");yes(h);
 await role(reviewer);eq((await statements("history",{id:h.id}))[0].explanation,"There may be two correct choices.");
 await role(master);yes((await openReports(reviewerOwn)).some(x=>x.reason==="other"));await deny(masterReports("resolve",{code:reviewerOwn,snapshot:"0".repeat(32),response:"Wrong owner"}));
 // Real existing reviewer grant/revoke RPC remains compatible and revocation immediately denies details.
 await role(master);const who=await manage("lookup",{email:"synthetic-1@example.invalid"});eq(who.reviewer,true);eq(await manage("revoke",{email:"synthetic-1@example.invalid",snapshot:who.snapshot,reason:"Synthetic reviewer revoked"}),{changed:true,reviewer:false});
 await role(reviewer);await deny(openReports(own));await deny(statements("history",{id:h.id}));
 // Bounded rate is on new rows, not duplicates: seed 20 prior distinct synthetic new reports in private fixture.
 await admin();await db.query("insert into quest_private.reports(edition,reporter,reason,explanation) select $1,$2,'other','Historical synthetic report' from generate_series(1,20)",[foreign,creator]);
 await role(creator);await deny(report(own,"other","A new statement exceeds the bounded report rate."),/Too many new/);
 await role(reporter);eq(await report(own),true); // still outstanding duplicate
 await admin();await db.exec(readFileSync("supabase/rollback/disable_report_explanations.sql","utf8"));
 await role(master);await deny(openReports(own));await role(reporter);await deny(access("report",{code:own})); // rollback never restores bypass
 console.log("PASS "+checks+" isolated report statement checks: migration preserving original records, exact match-only guard, verified sessions, plain-text validation, duplicate/reopen semantics, role scope, audit snapshot after cascade, immutable data, privacy, bounded new reports, and no unsafe rollback.");
}finally{await db.close();}
