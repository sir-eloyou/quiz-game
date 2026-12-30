import { fixture } from "./quest-fixture.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const {db,owner,reviewer,member,id,source,share,as,sql,run}=await fixture();
const read=f=>readFileSync("supabase/review/"+f+".sql","utf8");
const role=async(op,args={})=>(await db.query("select public.quest_manage_reviewers($1,$2) v",[op,JSON.stringify(args)])).rows[0].v;
const reports=async()=>(await db.query("select public.quest_master_reports('inbox','{}') v")).rows[0].v;
const ownerReview=async(op,args={})=>(await db.query("select public.quest_owner_review($1,$2) v",[op,JSON.stringify(args)])).rows[0].v;
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const deny=async(p)=>{await assert.rejects(p);checks++};
const reset=()=>db.exec("reset role");
const email="verified@example.test", revoke=async(s,reason="No longer moderating")=>role("revoke",{email,snapshot:s.snapshot,reason}), grant=async(s,reason="Approved moderator")=>role("grant",{email,snapshot:s.snapshot,reason});
try{
 const own=await share("pending");await reset();
 await db.exec("alter table auth.users add column email text, add column email_confirmed_at timestamptz,add column banned_until timestamptz,add column deleted_at timestamptz,add column is_anonymous boolean default false");
 await db.query("update auth.users set email='master@example.test',email_confirmed_at=now() where id=$1",[owner]);
 await db.query("update auth.users set email=$1,email_confirmed_at=now() where id=$2",[email,member]);
 await db.query("update auth.users set email='unverified@example.test' where id=$1",[reviewer]);
 await db.query("delete from quest_private.reviewers where member=$1",[reviewer]);
 await db.exec(sql("20270110120000_owner_review"));await db.exec(read("owner_report_status"));
 await db.query("insert into quest_private.reviewers values($1)",[owner]);await db.query("insert into quest_private.owner_admin(member) values($1)",[owner]);
 await db.exec(read("master_admin_reports"));await db.exec(read("master_admin_roles"));
 await as(owner);await ownerReview("publish",{code:own,reason:"Fixture"});eq(await role("history"),[]);
 eq(await role("lookup",{email:"master@example.test"}),{available:false});eq(await role("revoke",{email:"master@example.test",snapshot:"0".repeat(32),reason:"No self-removal"}),{available:false});
 eq(await role("lookup",{email:"unverified@example.test"}),{available:false});eq(await role("lookup",{email:"missing@example.test"}),{available:false});
 await deny(role("lookup",{email:"%@example.test",limit:100}));await deny(role("lookup",{email:"master"}));await deny(role("grant-admin",{email}));
 let state=await role("lookup",{email:" VERIFIED@example.test "});eq(state.available,true);eq(state.reviewer,false);eq(state.grantEligible,true);
 eq(Object.keys(state).sort(),["available","grantEligible","reviewer","snapshot"]);
 await deny(role(null,{email,snapshot:state.snapshot,reason:"Unexpected operation"}));await deny(grant(state," \t\n "));await deny(grant(state,"x".repeat(501)));await deny(role("grant",{email,snapshot:state.snapshot,reason:"ok",role:"master"}));
 await as(member);await deny(role("lookup",{email}));await deny(grant(state));await deny(role("history"));await deny(reports());await deny(run("approve",{code:own}));
 await as(null);await deny(role("lookup",{email}));await deny(grant(state));
 await as(owner);eq(await grant(state),{changed:true,reviewer:true});await deny(grant(state));eq((await role("history")).length,1);
 eq((await role("history"))[0].target,"v***@example.test");
 await as(member);await deny(reports());await deny(role("history"));await run("report",{code:own});eq((await run("queue")).map(v=>v.code),[own]);await run("approve",{code:own});eq(await run("queue"),[]);
 await as(owner);state=await role("lookup",{email});eq(state.reviewer,true);await deny(grant(state));eq(await revoke(state),{changed:true,reviewer:false});await deny(revoke(state));
 await as(member);await run("report",{code:own});eq(await run("queue"),[]);await deny(run("approve",{code:own}));await deny(run("reject",{code:own}));
 await as(owner);let h=await role("history");eq(h.length,2);eq(h.map(v=>v.action),["revoke","grant"]);eq(JSON.stringify(h).includes(member),false);eq(JSON.stringify(h).includes(email),false);
 await deny(db.exec("select * from quest_private.reviewer_role_log"));await deny(db.exec("delete from quest_private.reviewer_role_log"));
 // Stale lookup must not mutate a different account after email reassignment.
 state=await role("lookup",{email});await reset();await db.query("update auth.users set email='renamed@example.test' where id=$1",[member]);await db.query("update auth.users set email=$1,email_confirmed_at=now() where id=$2",[email,reviewer]);
 await as(owner);await deny(grant(state));eq((await role("lookup",{email})).reviewer,false);eq((await role("history")).length,2);
 // No self-removal and no accidental transfer of the master role.
 await reset();await deny(db.exec("delete from quest_private.reviewer_role_log"));eq((await db.query("select count(*)::int n from quest_private.owner_admin where member=$1",[owner])).rows[0].n,1);eq((await db.query("select count(*)::int n from quest_private.reviewers")).rows[0].n,1);
 await db.query("delete from quest_private.reviewers where member=$1",[owner]);await as(owner);await deny(role("history"));await deny(role("lookup",{email}));
 console.log("PASS",checks,"verified exact-account lookup, scope, reason, stale confirmation, grant/revoke, audit, immediate authorization, and master retention checks");
}finally{await db.close();}
