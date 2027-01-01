// Actual local application entry points with synthetic API stubs only.
// Run app at port 3017 with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54327.
// Server SQL/authorization are covered by separate PGlite migration tests.
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.QUIZ_TEST_BASE||"http://127.0.0.1:3017", mock = process.env.QUIZ_TEST_MOCK||"http://127.0.0.1:54327", out = process.env.QUIZ_TEST_PROOF||"../report-statements-preview";
if(new URL(base).hostname!=="127.0.0.1"||new URL(mock).hostname!=="127.0.0.1")throw Error("Synthetic localhost fixtures only");
const ids={master:"11111111-1111-4111-8111-111111111111",reviewer:"22222222-2222-4222-8222-222222222222",member:"33333333-3333-4333-8333-333333333333",creator:"44444444-4444-4444-8444-444444444444"};
const own="55555555-5555-4555-8555-555555555555", other="66666666-6666-4666-8666-666666666666", resolution="77777777-7777-4777-8777-777777777777";
const date="2026-12-30T12:00:00Z", explanation="The question needs a clearer explanation for this example.";
const unsafe="<img src=x onerror=alert(1)> should be displayed as plain text.";
const items=[{code:own,title:"Master's synthetic public quiz",access:"public",count:1},{code:other,title:"Other synthetic public quiz",access:"public",count:1}];
const q={kind:"Type answer",text:"Synthetic question",options:[],key:["fixture"],seconds:30,points:1000};
const ownReports=[{reportId:"safe-report-1",reason:"incorrect_answer",explanation,reportedAt:date,reporterEmail:"PRIVATE-ID-DO-NOT-RENDER"},{reportId:"legacy-report",reason:null,explanation:null,reportedAt:null}];
const otherReports=[{reportId:"safe-other-report",reason:"misleading_content",explanation:unsafe,reportedAt:date,reporterEmail:"PRIVATE-ID-DO-NOT-RENDER"}];
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const user=r=>({id:ids[r],email:r+"@example.test",aud:"authenticated",role:"authenticated",email_confirmed_at:date,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]});
const cookie=r=>"base64-"+b64({access_token:b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:ids[r],exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})+".synthetic-test-only",refresh_token:"synthetic",token_type:"bearer",expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,user:user(r)});
let resolved=false, failNextReport=false;
const requests=[];
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,mock),path=url.pathname;res.setHeader("Access-Control-Allow-Origin",base);res.setHeader("Access-Control-Allow-Headers","*");res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");res.setHeader("Content-Type","application/json");if(req.method==="OPTIONS"){res.writeHead(204);return res.end();}
 let uid;try{uid=JSON.parse(Buffer.from(String(req.headers.authorization||"").split(".")[1],"base64url")).sub}catch{}
 const role=Object.keys(ids).find(r=>ids[r]===uid);let data=[];
 const fail=()=>{res.writeHead(400);res.end(JSON.stringify({message:"Synthetic failure",code:"P0001"}));};
 if(path==="/auth/v1/user"){if(!role){res.writeHead(401);return res.end(JSON.stringify({message:"No account"}));}data=user(role);}
 else if(path.startsWith("/rest/v1/rpc/")){
  let text="";for await(const chunk of req)text+=chunk;const body=text?JSON.parse(text):{},fn=path.split("/").at(-1),{op,args}=body;requests.push({role,fn,op,args});
  if(fn==="quest_moderation_role")data=role==="master"?"master":role==="reviewer"?"reviewer":null;
  else if(fn==="quest_access"){
   if(op==="open")data={...items.find(e=>e.code===args.code),questions:[]};
   else if(op==="library")data=items;
   else if(op==="queue")data=role==="master"||role==="reviewer"?[{...items[1],questions:[q]}]:[];
   else if(op==="report"){if(role!=="member"||failNextReport){failNextReport=false;return fail();}assert.equal(args.code,other);data=true;}
  }else if(fn==="quest_master_reports"){
   if(role!=="master")return fail();
   if(op==="resolve"){assert.equal(args.code,own);assert.equal(args.snapshot,"exact-snapshot");resolved=true;data={resolved:2};}
   else data={reports:[...(!resolved?[{...items[0],mine:true,questionCount:1,reportCount:2,snapshot:"exact-snapshot"}]:[]),{...items[1],mine:false,questionCount:1,reportCount:1,snapshot:null}],history:resolved?[{id:resolution,code:own,title:items[0].title,time:date,reportCount:2,mine:true,response:"Checked the reported edition carefully.",decision:"owner-addressed"}]:[],historyLimit:100};
  }else if(fn==="quest_report_statements"){
   if(role==="master"){data=op==="history"?ownReports:args.code===own?ownReports:otherReports;}
   else if(role==="reviewer"&&op==="active"&&args.code===other)data=otherReports;
   else return fail();
  }else if(fn==="quest_owner_review")data={pending:[],history:[]};
  else if(fn==="quest_manage_reviewers")data=[];
 }
 return res.end(JSON.stringify(data));
});
await new Promise(r=>server.listen(Number(new URL(mock).port),"127.0.0.1",r));await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER||"/tmp/chromium",args:["--no-sandbox","--disable-webgl"]});
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};
const visible=async(l)=>{await l.first().waitFor({state:"visible",timeout:90000});checks++;};
async function pageFor(role,width,path){
 const ctx=await browser.newContext({viewport:{width,height:width<700?844:1000},reducedMotion:"reduce"});
 if(role)await ctx.addCookies([{name:"sb-127-auth-token",url:base,value:cookie(role)}]);
 await ctx.route("**/*",r=>{const u=r.request().url();return u.startsWith(base)||u.startsWith(mock)||u.startsWith("data:")||u.startsWith("blob:")?r.continue():r.abort();});
 const p=await ctx.newPage();await p.goto(base+path,{timeout:300000,waitUntil:"domcontentloaded"});return {ctx,p};
}
async function screenshot(p,name){
 eq(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await p.screenshot({path:out+"/"+name+".png",fullPage:true});
}
const reportCalls=()=>requests.filter(x=>x.fn==="quest_access"&&x.op==="report");
try{
 for(const width of [390,768,1366]){
  let {ctx,p}=await pageFor("member",width,"/library#quiz="+other);
  const report=p.getByRole("button",{name:"Report quiz",exact:true});await visible(report);
  const before=reportCalls().length;await report.click();
  const dialog=p.getByRole("dialog",{name:"Report a concern"}), send=dialog.getByRole("button",{name:"Submit report",exact:true});
  await visible(dialog);eq(await send.isDisabled(),true);
  await dialog.getByLabel("Reason").selectOption("incorrect_answer");
  await dialog.getByLabel("Explanation").fill(" short ");eq(await send.isDisabled(),true);
  await dialog.getByLabel("Explanation").fill("          ");eq(await send.isDisabled(),true);
  await dialog.getByLabel("Explanation").fill("<b>Invalid markup content</b>");eq(await send.isDisabled(),true);
  await visible(dialog.getByText("Use plain text without markup or control characters.",{exact:true}));
  await dialog.getByLabel("Explanation").fill("Contact personal@example.test about the problem.");eq(await send.isDisabled(),true);
  await visible(dialog.getByText("Remove email addresses and other personal information before submitting.",{exact:true}));
  await dialog.getByLabel("Explanation").fill("A".repeat(510));eq((await dialog.getByLabel("Explanation").inputValue()).length,500);
  eq(await reportCalls().length,before);await dialog.getByRole("button",{name:"Cancel"}).click();
  eq(await reportCalls().length,before);
  await report.click();await dialog.getByLabel("Reason").selectOption("incorrect_answer");
  await dialog.getByLabel("Explanation").fill("  "+explanation+"  ");
  eq(await send.isDisabled(),false);
  await screenshot(p,"report-dialog-"+width);
  if(width===390){failNextReport=true;await send.click();await visible(dialog.getByRole("alert"));eq(await dialog.getByLabel("Explanation").inputValue(),"  "+explanation+"  ");eq(await send.isDisabled(),false);}
  await send.click();await visible(p.getByText("Report submitted or already pending review.",{exact:true}));
  const submitted=reportCalls().at(-1);eq(submitted.args,{code:other,reason:"incorrect_answer",explanation});
  eq(await dialog.isVisible(),false);
  if(width===1366){
   await report.click();eq(await dialog.getByLabel("Explanation").inputValue(),"");
   await dialog.getByLabel("Reason").selectOption("incorrect_answer");await dialog.getByLabel("Explanation").fill(explanation);
   await send.click();await visible(p.getByText("Report submitted or already pending review.",{exact:true}));
  }
  await ctx.close();

  ({ctx,p}=await pageFor("master",width,"/admin"));
  await p.getByRole("button",{name:/Master Admin Reports/}).click({timeout:60000});
  await visible(p.getByText("2 active reports",{exact:false}));
  const cards=p.locator(".review-card");
  const ownCard=cards.filter({has:p.getByRole("heading",{name:items[0].title})});
  const otherCard=cards.filter({has:p.getByRole("heading",{name:items[1].title})});
  await ownCard.getByText("View report statements",{exact:true}).click();await visible(ownCard.getByText(explanation,{exact:true}));
  await visible(ownCard.getByText("Incorrect answer or question",{exact:true}));await visible(ownCard.getByText("No explanation provided.",{exact:true}));
  await otherCard.getByText("View report statements",{exact:true}).click();await visible(otherCard.getByText(unsafe,{exact:true}));
  eq(await p.getByText("PRIVATE-ID-DO-NOT-RENDER",{exact:false}).count(),0);
  eq(await otherCard.locator("img[src=x]").count(),0);
  await screenshot(p,"report-inbox-"+width);
  eq(await ownCard.getByRole("button",{name:"Resolve with response"}).count(),1);
  eq(await otherCard.getByRole("button",{name:"Review in queue →"}).count(),1);
  const lastActive=requests.filter(w=>w.fn==="quest_report_statements"&&w.op==="active").slice(-2);eq(lastActive.map(w=>w.args.code),[own,other]);
  await ctx.close();

  ({ctx,p}=await pageFor("reviewer",width,"/review"));
  await visible(p.getByRole("heading",{name:"Review",exact:true}));await p.getByText("Reported quiz · "+items[1].title,{exact:true}).click();
  await p.getByText("View report statements",{exact:true}).click();await visible(p.getByText(unsafe,{exact:true}));
  eq(await p.getByText(items[0].title,{exact:true}).count(),0);
  eq(await p.getByRole("button",{name:"Resolve with response"}).count(),0);
  eq(await p.getByRole("button",{name:"Dismiss report"}).count(),1);
  eq(await p.getByRole("button",{name:"Unpublish"}).count(),1);
  await screenshot(p,"report-reviewer-"+width);
  await ctx.close();
 }
 let {ctx,p}=await pageFor("master",390,"/admin");
 await p.getByRole("button",{name:/Master Admin Reports/}).click();
 await p.getByRole("button",{name:"Resolve with response"}).click();const confirm=p.getByRole("button",{name:"Confirm resolution"});
 eq(await confirm.isDisabled(),true);await p.getByLabel("Written response").fill("Checked the reported edition carefully.");await screenshot(p,"report-resolution-phone");
 await confirm.click();await visible(p.getByText(/2 reports addressed. Audit saved/));
 await p.getByText("Report resolution history (1)",{exact:true}).click();await p.getByText("View original statements",{exact:true}).click();await visible(p.getByText(explanation,{exact:true}));await visible(p.getByText("No explanation provided.",{exact:true}));eq(requests.filter(r=>r.fn==="quest_report_statements"&&r.op==="history").at(-1).args,{id:resolution});
 await p.getByRole("button",{name:"History",exact:true}).click();await p.getByText("View original statements",{exact:true}).click();await visible(p.getByText(explanation,{exact:true}));await ctx.close();
 ({ctx,p}=await pageFor("creator",390,"/admin"));await p.waitForURL("**/library");eq(await p.getByRole("button",{name:/Master Admin Reports|Manage roles/}).count(),0);await ctx.close();
 ({ctx,p}=await pageFor(null,390,"/library"));await visible(p.getByRole("heading",{name:items[1].title,exact:true}));
 const card=p.locator(".cq-live-card").filter({hasText:items[1].title});
 await card.getByRole("button",{name:"Report quiz",exact:true}).click();
 const guestDialog=p.getByRole("dialog",{name:"Report a concern"});await visible(guestDialog);
 const signIn=guestDialog.getByRole("link",{name:"Sign in to report"});await visible(signIn);
 eq(new URL(await signIn.getAttribute("href"),base).searchParams.get("next"),"/library?report="+other+"#quiz="+other);
 eq(await guestDialog.getByRole("combobox").count(),0);
 await guestDialog.getByRole("button",{name:"Cancel"}).click();await ctx.close();
 ({ctx,p}=await pageFor("member",390,"/library"));await visible(p.getByRole("heading",{name:items[1].title,exact:true}));
 const memberCard=p.locator(".cq-live-card").filter({hasText:items[1].title});
 await memberCard.getByRole("button",{name:"Report quiz",exact:true}).click();
 const memberDialog=p.getByRole("dialog",{name:"Report a concern"});await visible(memberDialog);
 eq(await memberDialog.getByRole("link",{name:/Find match|Host Bingo|Study guide/}).count(),0);
 eq(await p.locator(".cq-public-detail").count(),0);
 await memberDialog.getByRole("button",{name:"Cancel"}).click();await ctx.close();
 ({ctx,p}=await pageFor("member",390,"/library?report="+other+"#quiz="+other));
 await visible(p.getByRole("dialog",{name:"Report a concern"}));
 eq(new URL(p.url()).searchParams.has("report"),false);
 await p.getByRole("dialog").getByRole("button",{name:"Cancel"}).click();await ctx.close();
 console.log("PASS "+checks+" responsive reporter / master / independent reviewer / history checks; mock RPC only, no hosted calls.");
}finally{await browser.close();server.close();}
