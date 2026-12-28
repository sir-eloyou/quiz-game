import assert from "node:assert/strict";import fs from "node:fs/promises";import {chromium} from "playwright";
const base="http://127.0.0.1:3000";
await fs.mkdir("ceremony-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
// Invoke the real Skip action only while it is still Skip. Under software GPU
// load, a pointer action can land after the same button becomes Return.
async function skipIfMoving(dialog){
 await dialog.evaluate(el=>{if(el.dataset.stage!=="before"&&el.dataset.stage!=="moving")return;
  const button=el.querySelector("header button");
  if(!button||button.disabled||button.textContent.trim()!=="Skip animation")throw Error("Invalid Skip control");
  button.click();
 });
}

async function observeMotion(ctx){
 await ctx.addInitScript(()=>{
  window.__rankMotionEvents=[];
  window.__rankBefore=[];
  let lastStage="";
  const watch=()=>new MutationObserver(()=>{
   const modal=document.querySelector(".rank-ceremony[open]"), stage=modal?.dataset.stage||"closed";
   if(stage===lastStage)return;lastStage=stage;
   if(stage==="before")window.__rankBefore.push([...modal.querySelectorAll(".ceremony-name > b")].map(n=>n.textContent));
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["data-stage","open"]});
  if(document.documentElement)watch();else document.addEventListener("DOMContentLoaded",watch,{once:true});
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){
   const animation=animate.call(this,frames,options);
   if(this.classList.contains("ceremony-row")){
    const keyframes=animation.effect?.getKeyframes?.()??[];
    const round=Number(this.closest(".rank-ceremony")?.querySelector("header small")?.textContent.match(/ROUND (\d+)/)?.[1]);
    const duration=animation.effect?.getTiming?.().duration;
    if(keyframes.length>=2&&keyframes[0].transform!==keyframes.at(-1).transform&&duration===3800)
     window.__rankMotionEvents.push({round,stage:this.closest(".rank-ceremony")?.dataset.stage,from:keyframes[0].transform,to:keyframes.at(-1).transform,duration,started:animation.playState!=="idle"});
   }
   return animation;
  };
 });
}
async function motionObserved(page,after=0){
 await page.waitForFunction(after=>window.__rankMotionEvents.slice(after).some(e=>e.started&&e.stage==="moving"),after);
 assert.ok(await page.evaluate(after=>window.__rankMotionEvents.slice(after).some(e=>e.started&&e.stage==="moving"&&e.duration===3800&&e.from!==e.to),after),"native browser FLIP animation with nonzero displacement");
 return page.evaluate(()=>window.__rankMotionEvents.length);
}
async function observeFade(ctx){await ctx.addInitScript(()=>{window.__rankFades=[];let last="";const start=()=>new MutationObserver(()=>{const modal=document.querySelector(".rank-ceremony[open]"),stage=modal?.dataset.stage||"closed";if(stage===last)return;last=stage;if(stage==="fading")window.__rankFades.push({time:Date.now(),disabled:!!document.querySelector(".stage-tools .primary")?.disabled})}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["data-stage","disabled","open"]});if(document.documentElement)start();else document.addEventListener("DOMContentLoaded",start,{once:true})});}
try{
 for(const width of [375,768,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference",recordVideo:{dir:"ceremony-audit",size:{width,height:900}}});
   await observeFade(ctx);await observeMotion(ctx);
   await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
   const page=await ctx.newPage();page.setDefaultTimeout(15000);
   await page.goto(base+"/demo?mode=classic");
   await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
   await page.getByRole("button",{name:/Start game/}).click();
   await page.getByRole("button",{name:/Reveal answers/}).waitFor();await page.waitForTimeout(15100);
   await page.getByRole("button",{name:/Reveal answers/}).click();
   const d=page.locator(".rank-ceremony[open]");
   await d.waitFor();assert.equal(await d.locator(".ceremony-row").count(),30);
   assert.equal(await page.locator(".stage-tools .primary").isDisabled(),true);
   await page.waitForFunction(()=>window.__rankBefore.length>0);
   const prior=await page.evaluate(()=>window.__rankBefore[0]);
   assert.equal(prior.length,30,"real previous standings rendered");
   if(await d.getAttribute("data-stage")==="before")await page.screenshot({path:"ceremony-audit/"+width+"-prior.png"});
   // Headless software rasterization may outlast this transient stage. The
   // browser animation observer below records real nonzero FLIP motion at start.
   let movingSeen=await motionObserved(page);
   if(await d.getAttribute("data-stage")==="moving")await page.screenshot({path:"ceremony-audit/"+width+"-moving.png"});
   await page.locator('.rank-ceremony[data-stage="final"]').waitFor();
   const scores=(await d.locator(".ceremony-score").allTextContents()).map(x=>Number(x.replaceAll(",","")));
   assert.deepEqual(scores,scores.slice().sort((a,b)=>b-a));assert.equal(scores.length,30);
   assert.notDeepEqual(prior,await d.locator(".ceremony-name > b").allTextContents(),"previous order visibly changed to real final ranks");
   assert.ok(await d.locator('.ceremony-row[data-rise="true"]').count()>0);
   await page.screenshot({path:"ceremony-audit/"+width+"-final.png"});
   assert.equal(await d.getByText("Ranks are changing…",{exact:true}).count(),0);
   for(const [name,count] of [["Top 5",5],["Top 10",10],["Everyone",30]]){await d.getByRole("button",{name,exact:true}).click();assert.equal(await d.locator(".ceremony-row").count(),count);assert.equal(await d.getByRole("button",{name,exact:true}).getAttribute("aria-pressed"),"true");}
   await page.waitForTimeout(1100);assert.equal(await d.getAttribute("data-stage"),"final","manual host holds final ranks until Next");
   assert.equal(await d.getByRole("button",{name:/Next question/}).count(),0);
   await d.getByRole("button",{name:"Return to results"}).click();
   await d.waitFor({state:"hidden"});
   assert.ok(await page.evaluate(()=>window.__rankFades.some(f=>f.disabled)),"fade observed while underlying Next disabled");
   await page.locator(".round-review .round-question").waitFor();
   assert.equal(await page.locator(".stage-tools .primary").isDisabled(),false);
   await page.getByRole("button",{name:"Show leaderboard focus",exact:true}).click();
   await d.waitFor();assert.equal(await d.locator(".ceremony-row").count(),30);
   
   movingSeen=await motionObserved(page,movingSeen);
   if(await d.getAttribute("data-stage")==="moving")await page.screenshot({path:"ceremony-audit/"+width+"-replay-moving.png"});
   await skipIfMoving(d);
   await d.getByRole("button",{name:"Return to results",exact:true}).click();await d.waitFor({state:"hidden"});
   await page.getByRole("button",{name:/Next question/}).click();
   await page.getByRole("button",{name:/Reveal answers/}).waitFor();
   await page.getByText(/30\s*\/\s*30 answered/).waitFor({timeout:20000});
   await page.getByRole("button",{name:/Reveal answers/}).click();
   await d.waitFor();
   movingSeen=await motionObserved(page,movingSeen);
   await skipIfMoving(d);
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
 const mock="http://127.0.0.1:54321";let phase="open",idx=0,ticks=0;
 const question={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer."};
 const board=[{id:"p1",name:"First fixture",score:1000,previous:500,answered:true,look:{characterId:"fox",color:"red",item:"none"},streak:1,last:{value:["a"],points:500,ms:200,correct:true,streak:1}},{id:"p2",name:"Second fixture",score:1500,previous:0,answered:true,look:{characterId:"fox",color:"blue",item:"none"},streak:1,last:{value:["a"],points:1500,ms:200,correct:true,streak:1}}];
 await fixture.route("**/*",async r=>{
  const req=r.request(),url=req.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS"){await r.fulfill({status:204,headers});return;}
   const {op}=req.postDataJSON();let data=true;
   if(op==="state")data={host:true,mine:null,phase,idx,title:"Ceremony auto fixture",total:2,left:30000,q:question,board,paused:false,countdown:0,autoNext:true,autoDelay:5,autoReady:idx===0,autoWait:0};
   if(op==="auto_tick"){if(phase==="reveal")assert.equal(await host.locator(".rank-ceremony[open]").count(),0,"auto advance must never occur while focus is open");ticks++;if(phase==="open")phase="reveal";else{phase="open";idx=1;}}
   await r.fulfill({status:200,json:data,headers});return;
  }
  if(url.startsWith(base)||/^(data:|blob:)/.test(url))await r.continue();else await r.abort();
 });
 const host=await fixture.newPage();await host.goto(base+"/room/1000001");
 await host.locator(".rank-ceremony[open]").waitFor();assert.equal(ticks,1);
 await host.waitForTimeout(3500);assert.equal(ticks,1,"no auto advance while rank reveal is active");
 assert.equal(ticks,1,"no RPC while presentation is active");
 await host.locator(".rank-ceremony[open]").waitFor({state:"hidden"});
 await host.locator(".round-review .round-question").waitFor();
 await host.waitForTimeout(2600);assert.equal(ticks,1,"results remain visible after ceremony for configured hold");
 await host.getByRole("button",{name:/Reveal answers/}).waitFor({timeout:15000});
 assert.equal(ticks,2,"exactly one advance after the ceremony and review hold");await fixture.close();
}finally{await browser.close();}

