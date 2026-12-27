import assert from "node:assert/strict";import fs from "node:fs/promises";import {chromium} from "playwright";
const base="http://127.0.0.1:3000";
await fs.mkdir("ceremony-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
// Observe real transitions in the page, rather than polling a short-lived fade.
async function watchCeremony(context){
 await context.addInitScript(()=>{
  window.__ceremonyAudit=[];
  let prior="";
  const observe=()=>{
   const dialog=document.querySelector(".rank-ceremony[open]");
   const stage=dialog?.getAttribute("data-stage")||"closed";
   if(stage!==prior){
    prior=stage;
    window.__ceremonyAudit.push({stage,at:Date.now(),advanceDisabled:document.querySelector(".stage-tools .primary")?.disabled===true});
   }
  };
  new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["open","data-stage","disabled"]});
 });
}
try{
 for(const width of [375,768,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference",recordVideo:{dir:"ceremony-audit",size:{width,height:900}}});
   await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
   await watchCeremony(ctx);const page=await ctx.newPage();page.setDefaultTimeout(15000);
   await page.goto(base+"/demo?mode=classic");
   await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
   await page.getByRole("button",{name:/Start game/}).click();
   await page.getByRole("button",{name:/Reveal answers/}).waitFor();await page.waitForTimeout(15100);
   await page.getByRole("button",{name:/Reveal answers/}).click();
   const d=page.locator(".rank-ceremony[open]");
   await d.waitFor();assert.equal(await d.locator(".ceremony-row").count(),30);
   assert.equal(await page.locator(".stage-tools .primary").isDisabled(),true);
   await page.locator('.rank-ceremony[data-stage="before"]').waitFor();await page.screenshot({path:"ceremony-audit/"+width+"-prior.png"});
   const prior=await d.locator(".ceremony-name").allTextContents();
   await page.locator('.rank-ceremony[data-stage="moving"]').waitFor();
   await page.waitForTimeout(500);assert.ok(await d.locator(".ceremony-row").evaluateAll(rows=>rows.some(r=>r.getAnimations().length>0)),"real FLIP motion");
   await page.screenshot({path:"ceremony-audit/"+width+"-moving.png"});
   await page.locator('.rank-ceremony[data-stage="final"]').waitFor();
   const scores=(await d.locator(".ceremony-score").allTextContents()).map(x=>Number(x.replaceAll(",","")));
   assert.deepEqual(scores,scores.slice().sort((a,b)=>b-a));assert.equal(scores.length,30);
   assert.ok(await d.locator('.ceremony-row[data-rise="true"]').count()>0);
   await page.screenshot({path:"ceremony-audit/"+width+"-final.png"});
   await page.waitForTimeout(1100);assert.equal(await d.getAttribute("data-stage"),"final","manual host holds final ranks until Next");
   await d.getByRole("button",{name:/Next question/}).click();
   await page.waitForFunction(()=>window.__ceremonyAudit.some(e=>e.stage==="fading"));
   assert.equal(await page.evaluate(()=>window.__ceremonyAudit.find(e=>e.stage==="fading")?.advanceDisabled),true,"advance remains disabled throughout fade start");
   await d.waitFor({state:"hidden"});
   await page.getByRole("button",{name:/Reveal answers/}).waitFor();
   await page.getByRole("button",{name:/Reveal answers/}).click();
   await d.waitFor();await d.getByRole("button",{name:"Skip animation"}).click();
   await page.locator(".rank-ceremony[data-stage=final][open]").waitFor();
   await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});assert.equal(await page.locator(".stage-tools .primary").isDisabled(),false);
   await ctx.close();
 }
 const ctx=await browser.newContext({viewport:{width:375,height:900},reducedMotion:"reduce"});
 await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const page=await ctx.newPage();await page.goto(base+"/demo?mode=classic");await page.getByRole("button",{name:/Start game/}).click();await page.getByRole("button",{name:/Reveal answers/}).click();
 const d=page.locator('.rank-ceremony[data-stage="final"][open]');await d.waitFor();assert.equal(await d.locator(".ceremony-row").evaluateAll(rows=>rows.some(r=>r.getAnimations().length)),false);
 await page.screenshot({path:"ceremony-audit/375-reduced-motion.png"});await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});await ctx.close();

 // Isolated host RPC fixture deliberately reports ready immediately during the reveal.
 // The client must still withhold the auto tick until the complete presentation.
 const fixture=await browser.newContext({viewport:{width:1440,height:900}});
 const mock="http://127.0.0.1:54321";let phase="open",idx=0,ticks=0;const tickTimes=[];await watchCeremony(fixture);
 const question={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer."};
 const board=[{id:"p1",name:"First fixture",score:1000,previous:500,answered:true,look:{characterId:"fox",color:"red",item:"none"},streak:1,last:{value:["a"],points:500,ms:200,correct:true,streak:1}},{id:"p2",name:"Second fixture",score:1500,previous:0,answered:true,look:{characterId:"fox",color:"blue",item:"none"},streak:1,last:{value:["a"],points:1500,ms:200,correct:true,streak:1}}];
 await fixture.route("**/*",async r=>{
  const req=r.request(),url=req.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS"){await r.fulfill({status:204,headers});return;}
   const {op}=req.postDataJSON();let data=true;
   if(op==="state")data={host:true,mine:null,phase,idx,title:"Ceremony auto fixture",total:2,left:30000,q:question,board,paused:false,countdown:0,autoNext:true,autoDelay:5,autoReady:idx===0,autoWait:0};
   if(op==="auto_tick"){ticks++;tickTimes.push(Date.now());if(phase==="open")phase="reveal";else{phase="open";idx=1;}}
   await r.fulfill({status:200,json:data,headers});return;
  }
  if(url.startsWith(base)||/^(data:|blob:)/.test(url))await r.continue();else await r.abort();
 });
 const host=await fixture.newPage();await host.goto(base+"/room/1000001");
 await host.locator(".rank-ceremony[open]").waitFor();assert.equal(ticks,1);
 await host.waitForFunction(()=>window.__ceremonyAudit.some(e=>e.stage==="fading"));
 await host.locator(".rank-ceremony[open]").waitFor({state:"hidden"});
 await host.waitForFunction(()=>document.body.textContent.includes("2 / 2"));
 assert.equal(ticks,2,"exactly one advance after the ceremony");
 const transitions=await host.evaluate(()=>window.__ceremonyAudit);
 const stages=transitions.filter(e=>e.stage!=="closed");
 assert.deepEqual(stages.map(e=>e.stage),["before","moving","final","fading"]);
 assert.equal(stages.at(-1).advanceDisabled,true,"fade starts with host Next disabled");
 // Actual fade is 420ms. Allow a small scheduling margin on overloaded runners;
 // no second RPC may start during the movement, settled ranks, or early fade.
 assert(tickTimes[1]>=stages.at(-1).at+300,"auto RPC waited until the fade completed");
 assert(transitions.at(-1).stage==="closed","rank ceremony was dismissed");
 await fixture.close();
}finally{await browser.close();}

