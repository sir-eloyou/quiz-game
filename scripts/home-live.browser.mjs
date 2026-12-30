import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
const BASE="http://127.0.0.1:3000",API="http://127.0.0.1:54321",out="homepage-live-review";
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
   if(op==="library")return route.fulfill({headers,json:empty?[]:[...publicItems,{code:'00000000-0000-4000-8000-000000000777',title:'Fixture private quiz',count:15,access:'link'}]});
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
  const {page,context,pulses}=await fixture(w,h);await page.goto(BASE+"/");const shelf=page.locator(".public-shelf");
  await shelf.getByRole("heading",{name:"Fixture John 1",exact:true}).waitFor();
  await shelf.getByText("2 waiting",{exact:true}).waitFor();await shelf.getByText("Ready to join",{exact:true}).waitFor();
  assert.equal(await shelf.getByText("No one waiting",{exact:true}).count(),2);
  assert.equal(await shelf.getByText("Fixture private quiz",{exact:true}).count(),0);
  const join=shelf.getByRole("link",{name:"Join match · Fixture John 1",exact:true});assert.ok((await join.getAttribute("href")).includes(ids[0]+"&mode=classic&group=1"));
  assert.equal(await shelf.getByRole("link",{name:/Find match · /}).count(),2);
  assert.equal(await shelf.getByRole("link",{name:/Play solo · /}).count(),0);
  assert.equal(pulses(),0);await assertNoOverflow(page);checks+=6;
  await shelf.scrollIntoViewIfNeeded();await shelf.screenshot({path:out+"/homepage-"+w+".png"});await context.close();
 }
 {const {page,context}=await fixture(390,844,{broken:true});await page.goto(BASE+"/");const shelf=page.locator(".public-shelf");await shelf.getByText("Activity unavailable",{exact:true}).first().waitFor();assert.equal(await shelf.getByText("Ready to join",{exact:true}).count(),0);assert.equal(await shelf.getByText("No one waiting",{exact:true}).count(),0);assert.equal(await shelf.getByRole("link",{name:/Find match · /}).count(),3);await shelf.screenshot({path:out+"/homepage-unavailable-390.png"});checks+=3;await context.close();}
 {const {page,context}=await fixture(390,844,{empty:true});await page.goto(BASE+"/");const shelf=page.locator(".public-shelf");await shelf.getByText("Be the first to create a quiz",{exact:true}).waitFor();assert.equal(await shelf.locator(".shelf-live").count(),0);checks++;await context.close();}
 console.log("PASS "+checks+" homepage viewport/real data contract, privacy, status, links and disconnected fallback checks");
}finally{await browser.close();}
