// Actual local protected Admin UI + isolated synthetic PGlite RPCs. No production/AI/network.
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { fixture } from "./quest-fixture.mjs";
const base="http://127.0.0.1:3015", mock="http://127.0.0.1:54325";
const {db,owner,member,reviewer,id,source,share,as,run,sql}=await fixture();
const read=f=>readFileSync("supabase/review/"+f+".sql","utf8");
const ownerReview=async(op,args={})=>(await db.query("select public.quest_owner_review($1,$2) v",[op,JSON.stringify(args)])).rows[0].v;
const own=await share("pending");
await db.exec("reset role");
await db.exec("alter table auth.users add column email text, add column email_confirmed_at timestamptz,add column banned_until timestamptz,add column deleted_at timestamptz,add column is_anonymous boolean default false");
await db.query("update auth.users set email='master@example.test',email_confirmed_at=now() where id=$1",[owner]);
await db.query("update auth.users set email='creator@example.test',email_confirmed_at=now() where id=$1",[member]);
await db.query("update auth.users set email='verified.review@example.test',email_confirmed_at=now() where id=$1",[reviewer]);
await db.query("delete from quest_private.reviewers where member=$1",[reviewer]);
await db.exec(sql("20270110120000_owner_review"));await db.exec(read("owner_report_status"));
await db.query("insert into quest_private.reviewers values($1)",[owner]);await db.query("insert into quest_private.owner_admin(member) values($1)",[owner]);
await as(owner);await ownerReview("publish",{code:own,reason:"Synthetic approval"});
await as(member);source.title="Ocean facts – other creator";await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[id,JSON.stringify(source)]);
const foreign=await share("pending");
await as(owner);await run("approve",{code:foreign});
await as(member);await run("report",{code:own});
await as(reviewer);await run("report",{code:own});await run("report",{code:foreign});
await db.exec("reset role");await db.exec(read("master_admin_reports"));await db.exec(read("master_admin_roles"));
const date="2026-12-30T12:00:00Z";
const users=new Map([[owner,"master@example.test"],[member,"creator@example.test"],[reviewer,"verified.review@example.test"]].map(([uid,email])=>[uid,{id:uid,aud:"authenticated",role:"authenticated",email,email_confirmed_at:date,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]}]));
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const token=uid=>b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:uid,exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})+".synthetic-test-only";
const cookie=uid=>"base64-"+b64({access_token:token(uid),refresh_token:"synthetic-test",token_type:"bearer",expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,user:users.get(uid)});
const writes=[];let chain=Promise.resolve();
const server=http.createServer(async(req,res)=>{
 res.setHeader("Access-Control-Allow-Origin",base);res.setHeader("Access-Control-Allow-Headers","*");res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");res.setHeader("Content-Type","application/json");
 if(req.method==="OPTIONS"){res.writeHead(204);return res.end();}
 const path=new URL(req.url,mock).pathname;
 let uid;try{uid=JSON.parse(Buffer.from(String(req.headers.authorization||"").split(".")[1],"base64url")).sub}catch{}
 if(path==="/auth/v1/user"){if(!users.has(uid)){res.writeHead(401);return res.end(JSON.stringify({message:"No synthetic user"}));}return res.end(JSON.stringify(users.get(uid)));}
 if(path.startsWith("/rest/v1/rpc/")&&req.method==="POST"){
  let json="";for await(const b of req)json+=b;let payload;try{payload=JSON.parse(json)}catch{payload={}}
  const fn=path.split("/").at(-1), known=["quest_access","quest_owner_review","quest_master_reports","quest_manage_reviewers"].includes(fn);
  if(fn==="quest_moderation_role")return res.end(JSON.stringify(uid===owner?"master":null));
  if(!known)return res.end("[]");
  const task=async()=>{try{
    await as(users.has(uid)?uid:null);
    const result=(await db.query("select public."+fn+"($1,$2) v",[payload.op,JSON.stringify(payload.args||{})])).rows[0].v;
    if(["resolve","grant","revoke","approve","reject"].includes(payload.op))writes.push([fn,payload.op]);
    res.end(JSON.stringify(result));
  }catch(e){res.writeHead(400);res.end(JSON.stringify({code:"P0001",message:e.message}));}};
  chain=chain.then(task,task);return;
 }
 return res.end("[]");
});
await new Promise(r=>server.listen(54325,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl"]});
async function pageFor(uid,width,height){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
 await ctx.addCookies([{name:"sb-127-auth-token",url:base,value:cookie(uid)}]);
 await ctx.route("**/*",r=>{const u=r.request().url();return u.startsWith(base)||u.startsWith(mock)||u.startsWith("data:")||u.startsWith("blob:")?r.continue():r.abort()});
 const page=await ctx.newPage();await page.goto(base+(uid===owner?"/admin":"/library"),{timeout:120000});return {ctx,page};
}
const capture=(p,name)=>p.locator(name.includes("response-phone")||name.includes("confirm-phone") ? "dialog[open]" : ".admin-review").screenshot({path:"../final-"+name+".png"});
try{
 let {ctx,page:p}=await pageFor(owner,1366,900);
 await p.getByRole("button",{name:/Master Admin Reports/}).waitFor({timeout:60000});
 await p.getByRole("button",{name:/Master Admin Reports/}).click();
 await p.getByRole("heading",{name:"Master Admin Reports"}).waitFor();
 await p.getByText("2 active reports",{exact:true}).waitFor();
 assert.equal(await p.getByText("1 active report",{exact:true}).count(),1);
 assert.equal(await p.getByRole("button",{name:"Resolve with response"}).count(),1);
 assert.equal(await p.getByRole("button",{name:"Review in queue →"}).count(),1);
 await capture(p,"master-admin-report-desktop");
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await ctx.close();

 ({ctx,page:p}=await pageFor(owner,390,844));
 await p.getByRole("button",{name:/Master Admin Reports/}).click({timeout:60000});
 await p.getByText("2 active reports",{exact:true}).waitFor();await capture(p,"master-admin-report-phone");
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.getByRole("button",{name:"Resolve with response"}).click();
 const confirm=p.getByRole("button",{name:"Confirm resolution"});
 assert.equal(await confirm.isDisabled(),true);
 await p.getByLabel("Written response").fill("Verified the synthetic quiz against the reviewed edition and addressed the report.");
 await capture(p,"master-admin-response-phone");
 await confirm.click();
 await p.getByText(/2 reports addressed. Audit saved/).waitFor();
 assert.equal(await p.getByRole("button",{name:"Resolve with response"}).count(),0);
 await p.getByText(/Report resolution history/).click();
 await p.getByText("Verified the synthetic quiz against the reviewed edition and addressed the report.",{exact:true}).waitFor();
 await capture(p,"master-admin-report-history");
 await p.getByRole("button",{name:"Review in queue →"}).click();
 const item=p.locator("#review-"+foreign);await item.waitFor();
 assert.equal(await item.evaluate(e=>e.open),true);
 assert.equal(await item.getByRole("button",{name:"Dismiss report"}).count(),1);
 assert.equal(await item.getByRole("button",{name:"Unpublish"}).count(),1);
 await p.getByRole("button",{name:"Manage roles"}).click();
 await p.getByLabel("Exact account email").fill("verified.review@example.test");
 await p.getByRole("button",{name:"Find verified account"}).click();
 await p.getByRole("button",{name:"Assign reviewer"}).waitFor();
 await capture(p,"master-admin-roles-phone");
 await p.getByRole("button",{name:"Assign reviewer"}).click();
 const roleConfirm=p.getByRole("button",{name:"Confirm reviewer"});assert.equal(await roleConfirm.isDisabled(),true);
 await p.getByLabel("Reason for role change").fill("Synthetic moderation review");
 await capture(p,"master-admin-role-confirm-phone");
 await roleConfirm.click();await p.getByText("Reviewer assigned. Audit saved.").waitFor();
 await p.getByLabel("Exact account email").fill("verified.review@example.test");
 await p.getByRole("button",{name:"Find verified account"}).click();
 await p.getByRole("button",{name:"Remove reviewer access"}).click();
 await p.getByLabel("Reason for role change").fill("Synthetic moderation finished");
 await p.getByRole("button",{name:"Confirm removal"}).click();await p.getByText("Reviewer access removed. Audit saved.").waitFor();
 await p.getByText(/Role change history/).click();await p.getByText("Synthetic moderation finished",{exact:true}).waitFor();await capture(p,"master-admin-role-history");
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await ctx.close();

 ({ctx,page:p}=await pageFor(member,390,844));
 await p.getByRole("heading",{name:"Quiz library"}).waitFor();
 await p.waitForTimeout(800);
 assert.equal(await p.getByRole("button",{name:/Master Admin Reports|Manage roles/}).count(),0);
 await ctx.close();
 assert.deepEqual(writes,[["quest_master_reports","resolve"],["quest_manage_reviewers","grant"],["quest_manage_reviewers","revoke"]]);
 await chain;await db.exec("reset role");
 assert.equal((await db.query("select count(*)::int n from quest_private.reports")).rows[0].n,3);
 assert.equal((await db.query("select count(*)::int n from quest_private.report_resolution_items")).rows[0].n,2);
 assert.equal((await db.query("select count(*)::int n from quest_private.reviewer_role_log")).rows[0].n,2);
 console.log("PASS actual protected Admin desktop/phone responsive Master Admin inbox, own response modal, audit, existing independent queue, role lookup/grant/revoke and ordinary-user isolation using PGlite RPCs");
}finally{await browser.close();server.close();await db.close();}
