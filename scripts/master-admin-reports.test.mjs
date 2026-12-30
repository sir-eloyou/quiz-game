import { fixture } from "./quest-fixture.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const {db,owner,reviewer,member,id,source,share,as,sql,run}=await fixture();
const read=(f)=>readFileSync("supabase/review/"+f+".sql","utf8");
const master=async(op,args={})=>(await db.query("select public.quest_master_reports($1,$2) v",[op,JSON.stringify(args)])).rows[0].v;
const ownerReview=async(op,args={})=>(await db.query("select public.quest_owner_review($1,$2) v",[op,JSON.stringify(args)])).rows[0].v;
const oldStatus=async()=>(await db.query("select public.quest_owner_report_status() v")).rows[0].v;
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const deny=async(p)=>{await assert.rejects(p);checks++};
const reset=()=>db.exec("reset role");
const inbox=()=>master("inbox");
const report=(code)=>run("report",{code});
const resolve=(v,response="Checked the reported edition and documented the answer.")=>master("resolve",{code:v.code,snapshot:v.snapshot,response});
try {
 const own=await share("pending");
 await reset();await db.exec(sql("20270110120000_owner_review"));await db.exec(read("owner_report_status"));
 await db.query("insert into quest_private.reviewers values($1)",[owner]);
 await db.query("insert into quest_private.owner_admin(member) values($1)",[owner]);
 await as(owner);await ownerReview("publish",{code:own,reason:"Verified synthetic answers"});
 await as(member);await report(own);await report(own);
 // Legacy active reports survive migration with original edition/reporter and unknown time.
 await reset();await db.exec(read("master_admin_reports"));
 eq((await db.query("select edition,reporter,reported_at from quest_private.reports")).rows,[{edition:own,reporter:member,reported_at:null}]);
 // Current role setup is sole verified master, no other reviewer; then add independent reviewer to test existing framework.
 await db.query("delete from quest_private.reviewers where member=$1",[reviewer]);
 await as(owner);let state=await inbox();eq(state.reports.length,1);eq(state.reports[0].mine,true);eq(state.reports[0].reportCount,1);eq(state.history,[]);
 const initial=state.reports[0];eq(Object.keys(initial).sort(),["code","mine","questionCount","reportCount","snapshot","title"]);
 eq((await oldStatus()).reports[0].reportCount,1);
 await deny(resolve(initial,"  \n\t "));await deny(resolve(initial,"x".repeat(501)));await deny(master("resolve",{code:own,snapshot:initial.snapshot,response:"ok",extra:"evil"}));await deny(master("publish",{code:own}));
 await deny(run("approve",{code:own}));await deny(run("reject",{code:own}));
 for(const target of ["reports","report_resolution_log","report_resolution_items"]) {
  await deny(db.exec("select * from quest_private."+target));await deny(db.exec("delete from quest_private."+target));
 }
 // Ordinary authenticated users and anonymous sessions cannot use Master Admin.
 await as(null);await deny(inbox());await deny(report(own));
 await as(member);await deny(inbox());await deny(resolve(initial));
 // An additional report makes an old snapshot stale.
 await reset();await db.query("insert into quest_private.reviewers values($1)",[reviewer]);
 await as(reviewer);await deny(inbox());await report(own);
 await as(owner);await deny(resolve(initial));state=await inbox();eq(state.reports[0].reportCount,2);
 // New pending revision remains blocked until all active reports reviewed.
 await db.query("update desk_docs set data=jsonb_set(data,'{title}',to_jsonb('Revised'::text)) where id=$1",[id]);source.title="Revised";const revised=await share("pending");
 await deny(ownerReview("publish",{code:revised,reason:"Correction"}));
 eq(await resolve(state.reports[0]),{resolved:2});
 eq((await inbox()).reports,[]);eq((await inbox()).history[0].response,"Checked the reported edition and documented the answer.");
 eq((await oldStatus()).reports,[]);
 await deny(resolve(state.reports[0])); // replay is stale
 await reset();eq((await db.query("select count(*)::int n from quest_private.reports")).rows[0].n,2);
 eq((await db.query("select count(*)::int n from quest_private.report_resolution_items")).rows[0].n,2);
 eq((await db.query("select count(*)::int n from quest_private.report_resolution_log")).rows[0].n,1);
 await deny(db.exec("update quest_private.report_resolution_log set title='tampered'"));
 await deny(db.exec("delete from quest_private.report_resolution_items"));
 // Same account reporting again after resolution reopens it, but active repeats dedupe.
 await as(member);await report(own);await report(own);await as(owner);
 state=await inbox();eq(state.reports[0].reportCount,1);await deny(resolve(initial));await deny(ownerReview("publish",{code:revised,reason:"Correction"}));
 eq(await resolve(state.reports[0],"Checked the newly reopened report."),{resolved:1});
 eq(await ownerReview("publish",{code:revised,reason:"Correction"}),true);
 await deny(resolve(state.reports[0])); // old edition revoked
 // Different creator retains ordinary independent review/reject workflow.
 await as(reviewer);await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[id,JSON.stringify(source)]);
 const foreign=await share("pending");
 await as(owner);await run("approve",{code:foreign});
 await as(member);await report(foreign);
 await as(owner);state=await inbox();eq(state.reports[0].mine,false);eq(state.reports[0].snapshot,null);
 eq((await run("queue")).map(v=>v.code),[foreign]);
 await deny(master("resolve",{code:foreign,snapshot:"0".repeat(32),response:"Not my quiz"}));
 await run("approve",{code:foreign});eq((await inbox()).reports,[]);eq((await inbox()).history[0].decision,"independent-dismissed");
 await as(member);await report(foreign);await as(owner);eq((await inbox()).reports[0].reportCount,1);
 await run("reject",{code:foreign});eq((await inbox()).reports,[]);eq((await inbox()).history[0].decision,"independent-unpublished");
 // Private quiz cannot end up in Master Admin inbox or be reported.
 await as(reviewer);const link=await share("link",true);
 await as(member);await deny(report(link));await as(owner);eq((await inbox()).reports,[]);
 // Audit is persistent and does not expose actor/account identifiers in the public response.
 const history=(await inbox()).history;eq(history.length,4);
 for(const h of history)eq(Object.keys(h).sort(),["code","decision","id","mine","reportCount","response","time","title"]);
 const text=JSON.stringify(history);eq(text.includes(member),false);eq(text.includes(reviewer),false);eq(text.includes(owner),false);
 await reset();eq((await db.query("select count(*)::int n from quest_private.reports")).rows[0].n,5);
 eq((await db.query("select count(*)::int n from quest_private.report_resolution_items")).rows[0].n,5);
 // Revoking reviewer designation revokes access with existing cascade policy.
 await db.query("delete from quest_private.reviewers where member=$1",[owner]);
 await as(owner);await deny(inbox());await deny(resolve(initial));
 console.log("PASS",checks,"master admin scope, original report retention, stale snapshots, re-report, audit, independent review, private data and role revocation checks");
} finally {await db.close();}
