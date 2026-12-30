import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
const BASE="http://127.0.0.1:3000",API="http://127.0.0.1:54321",out="live-activity-preview";
const ids=[1,2,3].map(n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"));
const publicItems=["Fixture John 1","Fixture Matthew 3 · Mark 1","Fixture Matthew 4 · Luke 4–5"].map((title,i)=>({code:ids[i],title,access:"public",guests:true,count:15}));
const fixtureCounts=[{code:ids[0],online:3,waiting:2,joinGroup:true,joinMode:"classic"},{code:ids[1],online:1,waiting:0,joinGroup:null,joinMode:null},{code:ids[2],online:0,waiting:0,joinGroup:null,joinMode:null}];
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
let checks=0;
async function fixture(width,height,{empty=false,broken=false,own=false,dynamic}={}){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
 if(own)await context.addInitScript(()=>sessionStorage.setItem("quest.duel.v1","group:00000000-0000-4000-8000-000000000099"));
 let pulses=0;
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===BASE)return route.continue();
  if(url.origin!==API)return route.abort();
  const headers={"Access-Control-Allow-Origin":BASE,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Content-Type":"application/json"};
  if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
  let request;try{request=req.postDataJSON()}catch{}
  const op=request?.op;
  if(url.pathname.endsWith("/quest_access")){
   if(op==="library")return route.fulfill({headers,json:empty?[]:publicItems});
   if(op==="open")return route.fulfill({headers,json:{...publicItems[0],questions:[{kind:"Multiple choice",text:"Fixture question",options:[{id:"a",text:"Answer"},{id:"b",text:"Other"}],key:["a"],seconds:30,points:1000}]}});
  }
  if(url.pathname.endsWith("/quest_live_activity")){
   if(op==="snapshot"){const items=dynamic?ids.map(code=>({code,online:[...dynamic.values()].filter(x=>x.code===code&&x.expiry>Date.now()).length,waiting:0,joinGroup:null,joinMode:null})):fixtureCounts;return route.fulfill({headers,json:broken?{error:"Unavailable"}:{items:items.filter(x=>request.args.codes.includes(x.code))}});}
   if(op==="pulse"){pulses++;if(dynamic&&request.args.kind==="practice")dynamic.set(request.args.token,{code:request.args.code,expiry:Date.now()+18000});return route.fulfill({headers,json:{ok:true}});}
   if(op==="leave"){dynamic?.delete(request.args.token);return route.fulfill({headers,json:{ok:true}});}
  }
  if(url.pathname.endsWith("/quest_group")&&op==="state")return route.fulfill({headers,json:{phase:"ready",code:ids[0],title:publicItems[0].title,players:[{name:"HIDDEN TEST NAME",ready:true},{name:"OTHER PRIVATE NAME",ready:true}],seat:0,left:18000}});
  return route.fulfill({status:401,headers,json:{message:"No authenticated fixture"}});
 });
 const page=await context.newPage();return {context,page,pulses:()=>pulses};
}
async function assertNoOverflow(page){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);checks++}
async function snap(page,name){await page.screenshot({path:out+"/"+name+".png",fullPage:true});}
try{
 for(const [w,h] of [[320,700],[390,844],[768,1024],[1366,900]]){
  const {page,context}=await fixture(w,h);await page.goto(BASE+"/library");await page.getByRole("heading",{name:"Fixture John 1",exact:true}).waitFor();
  await page.getByText("3 online",{exact:true}).waitFor();await page.getByText("2 waiting",{exact:true}).waitFor();await page.getByText("Offline",{exact:true}).waitFor();await assertNoOverflow(page);
  await snap(page,"library-"+w);const join=page.getByRole("link",{name:"Join match",exact:true});assert.equal(await join.count(),1);assert.ok((await join.getAttribute("href")).includes(ids[0]));assert.ok((await join.getAttribute("href")).includes("group=1"));
  assert.equal(await page.getByRole("link",{name:"Start waiting",exact:true}).count(),2);checks+=3;
  await page.getByRole("button",{name:"Live activity",exact:true}).click();await page.getByRole("heading",{name:"Fixture Matthew 4 · Luke 4–5",exact:true}).waitFor({state:"hidden"});checks++;
  await page.getByRole("button",{name:"All quizzes",exact:true}).click();await page.getByRole("heading",{name:"Fixture Matthew 4 · Luke 4–5",exact:true}).waitFor();
  await page.getByRole("searchbox",{name:"Search public quizzes"}).fill("John");await page.getByRole("heading",{name:"Fixture Matthew 3 · Mark 1",exact:true}).waitFor({state:"hidden"});checks++;await context.close();
 }
 {
 const {page,context}=await fixture(390,844,{broken:true});await page.goto(BASE+"/library");await page.getByText("Live activity unavailable. You can still find a match.",{exact:true}).waitFor();assert.equal(await page.getByRole("link",{name:"Find match",exact:true}).count(),3);assert.equal(await page.getByText("Offline",{exact:true}).count(),0);checks+=2;await snap(page,"activity-unavailable-390");await context.close();
 }
 {
 const {page,context}=await fixture(390,844,{empty:true});await page.goto(BASE+"/library");await page.getByText("Be the first to create a quiz",{exact:true}).waitFor();assert.equal(await page.getByRole("searchbox",{name:"Search public quizzes"}).count(),0);checks++;await snap(page,"empty-390");await context.close();
 }
 {
 const {page,context,pulses}=await fixture(390,844,{own:true});await page.goto(BASE+"/library");await page.getByText("Match ready!",{exact:true}).waitFor();assert.equal(await page.getByText("HIDDEN TEST NAME",{exact:false}).count(),0);assert.equal(await page.getByText("OTHER PRIVATE NAME",{exact:false}).count(),0);assert.ok((await page.getByRole("link",{name:"Join now",exact:true}).getAttribute("href")).includes(ids[0]));await assertNoOverflow(page);checks+=3;await snap(page,"match-ready-390");await context.close();
 }
 {
 const {page,context,pulses}=await fixture(390,844);await page.goto(BASE+"/library");await page.getByText("3 online",{exact:true}).waitFor();assert.equal(pulses(),0);await page.getByRole("link",{name:"Details / report",exact:true}).first().click();await page.waitForURL(BASE+"/library#quiz="+ids[0]);await page.getByRole("heading",{name:publicItems[0].title,exact:true}).waitFor();await page.waitForTimeout(1000);assert.equal(pulses(),0);assert.equal(await page.getByRole("button",{name:"Start practice"}).count(),0);checks+=2;await context.close();
 }
 {const dynamic=new Map();const viewer=await fixture(390,844,{dynamic});const player=await fixture(390,844,{dynamic});await viewer.page.goto(BASE+"/library");await viewer.page.getByText("Offline",{exact:true}).first().waitFor();await player.page.goto(BASE+"/library#quiz="+ids[0]);await player.page.getByRole("heading",{name:publicItems[0].title,exact:true}).waitFor();await player.page.waitForTimeout(1500);assert.equal(viewer.pulses(),0);assert.equal(player.pulses(),0);assert.equal(await player.page.getByRole("link",{name:"Find match →"}).count(),1);checks+=2;await viewer.context.close();await player.context.close();}
 console.log("PASS "+checks+" synthetic browser checks: viewport geometry, per-quiz display, modes, filters, disconnected fallback, empty library, real own-seat toast UI and private-name suppression, public details do not generate false practice presence.");
}finally{await browser.close();}
