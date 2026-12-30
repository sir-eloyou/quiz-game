import { fixture } from "./quest-fixture.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { db, owner, reviewer, id, member, source, share, as, sql, run } = await fixture();
const ownerReview=async(op,args={})=>(await db.query("select public.quest_owner_review($1,$2) as v",[op,JSON.stringify(args)])).rows[0].v;
const status=async()=>(await db.query("select public.quest_owner_report_status() as v")).rows[0].v;
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const deny=async(p)=>{await assert.rejects(p);checks++};
try {
 const own=await share("pending");
 await db.exec("reset role");
 await db.exec(sql("20270110120000_owner_review"));
 await db.exec(readFileSync("supabase/review/owner_report_status.sql","utf8"));
 await db.query("insert into quest_private.reviewers values($1)",[owner]);
 await db.query("insert into quest_private.owner_admin(member) values($1)",[owner]);
 await as(owner);
 await ownerReview("publish",{code:own,reason:"Verified synthetic answers"});
 eq(await status(),{reports:[],independentReviewers:1});
 await as(member);
 await run("report",{code:own});await run("report",{code:own}); // same reporter, no duplicate
 await deny(status());
 await as(null);await deny(status());await deny(run("report",{code:own}));
 await as(owner);await run("report",{code:own});
 eq(await run("queue"),[]); // root cause reproduced: own reports are intentionally excluded
 eq(await status(),{independentReviewers:1,reports:[{code:own,title:"Clouds",questionCount:1,reportCount:2}]});
 await deny(run("approve",{code:own}));await deny(run("reject",{code:own}));
 await deny(db.exec("delete from quest_private.reports"));
 await as(reviewer);await deny(status());eq((await run("queue")).length,1);
 // Accumulate another creator's reported edition: it must not enter the owner view.
 await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[id,JSON.stringify(source)]);
 const foreign=await share("pending");
 await as(owner);await run("approve",{code:foreign});
 await as(member);await run("report",{code:foreign});
 await as(owner);
 eq((await status()).reports.map(v=>v.code),[own]);
 eq((await run("queue")).map(v=>v.code),[foreign]);
 // Existing policy still blocks a new own revision while report is active.
 await db.query("update desk_docs set data=jsonb_set(data,'{title}',to_jsonb('Revised'::text)) where id=$1",[id]);
 source.title="Revised";const next=await share("pending");
 await deny(ownerReview("publish",{code:next,reason:"Correction"}));
 await db.exec("reset role");await db.query("delete from quest_private.reviewers where member=$1",[reviewer]);
 await as(owner);eq((await status()).independentReviewers,0);
 eq((await status()).reports[0].reportCount,2);
 await db.exec("reset role");await db.query("insert into quest_private.reviewers values($1)",[reviewer]);
 await as(reviewer);await run("approve",{code:own});
 await as(owner);eq((await status()).reports,[]);
 eq(await ownerReview("publish",{code:next,reason:"Correction independently cleared"}),true);
 await db.exec("reset role");await db.exec(readFileSync("supabase/rollback/owner_report_status.sql","utf8"));
 eq((await db.query("select count(*)::int n from quest_private.reports")).rows[0].n,1);
 await deny(status());
 console.log(`PASS ${checks} owner report visibility, isolation, independent moderation and rollback checks`);
} finally { await db.close(); }
