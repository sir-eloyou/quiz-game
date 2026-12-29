import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir("tv-action-preview/survival",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const ticket="66666666-6666-4666-8666-666666666666";
try{
 for(const [width,height,reducedMotion] of [[1280,720,"no-preference"],[1440,810,"no-preference"],[1920,1080,"no-preference"],[844,390,"no-preference"],[390,844,"reduce"]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion,...(width===1440?{recordVideo:{dir:"tv-action-preview/survival/video",size:{width,height}}}:{})});
  await context.addInitScript(()=>{window.tvAudioStarts=0;const original=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.tvAudioStarts++;return original.apply(this,args)}});
  await context.addInitScript(()=>{window.tvCeremonyTimeline=[];let current=null;const sample=()=>{if(!current)return;const monster=document.querySelector(".tv-survival-monster"),aura=document.querySelector(".tv-survival-aura i"),title=document.querySelector(".tv-survival-result");if(monster&&aura&&title){const mo=Number(getComputedStyle(monster).opacity),ao=Number(getComputedStyle(aura).opacity),to=Number(getComputedStyle(title).opacity);current.max.monster=Math.max(current.max.monster||0,mo);current.max.aura=Math.max(current.max.aura||0,ao);current.max.title=Math.max(current.max.title||0,to);if(to>.95){const m=monster.getBoundingClientRect(),t=title.getBoundingClientRect();current.separated=current.separated||m.bottom<=t.top+8}}requestAnimationFrame(sample)};new MutationObserver(()=>{const node=document.querySelector(".tv-boss-bigbang,.tv-boss-survival");if(node&&!current){current={start:performance.now(),end:null,max:{},separated:false};window.tvCeremonyTimeline.push(current);requestAnimationFrame(sample)}else if(!node&&current){current.end=performance.now();current=null}}).observe(document,{childList:true,subtree:true})});
  let phase="open",hits=2,failure=false,roundHits=0;
  const feed=()=>({title:"Live game",mode:"Boss Battle",phase,round:4,total:4,left:18000,prompt:phase==="finished"?null:"What can we learn by practicing together?",options:["PRIVATE_ANSWER"],key:"PRIVATE_KEY",players:[{name:"Player 1",hero:"fox",score:1000},{name:"Player 2",hero:"cat",score:800}],action:{kind:"boss",health:8,hits,roundHits}});
  await context.route("**/rest/v1/rpc/**",route=>route.fulfill({status:route.request().method()==="OPTIONS"?204:failure?503:200,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"*"},contentType:"application/json",body:route.request().method()==="OPTIONS"?"":JSON.stringify(failure?{message:"fixture interruption"}:feed())}));
  const page=await context.newPage();
  await page.goto("http://127.0.0.1:3000/watch#room:"+ticket);
  await page.locator(".tv-monster").waitFor({timeout:30000});
  const ceremony=page.getByRole("status",{name:"Titan survived result"});
  assert.equal(await ceremony.count(),0);
  phase="reveal";hits=5;roundHits=3;
  await page.getByText("3 HP left",{exact:true}).waitFor();
  assert.equal(await ceremony.count(),0);assert.equal(await page.locator(".tv-boss-bigbang").count(),0);
  assert.equal(await page.evaluate(()=>window.tvAudioStarts),0);
  if(width!==1440)await page.getByRole("button",{name:"Effects off"}).click();
  await page.screenshot({path:"tv-action-preview/survival/survival-"+width+"x"+height+"-before.png",fullPage:true});
  phase="finished";roundHits=0;
  await ceremony.waitFor();
  const started=await page.evaluate(()=>window.tvCeremonyTimeline[0]?.start??performance.now());
  const until=async(ms)=>{const now=await page.evaluate(()=>performance.now());await page.waitForTimeout(Math.max(0,ms-(now-started)))};
  assert.equal(await page.locator(".tv-boss-bigbang").count(),0);
  assert.equal(await page.locator("dialog[open]").count(),0);
  assert.equal(await ceremony.getAttribute("data-duration"),"5000");
  assert.equal(await ceremony.getByRole("meter").getAttribute("aria-valuenow"),"3");
  assert.equal(await ceremony.getByRole("meter").getAttribute("aria-valuemax"),"8");
  assert(await ceremony.getByText("TITAN SURVIVED!",{exact:true}).isVisible());
  assert(await ceremony.getByText("Try harder, team!",{exact:true}).isVisible());
  const box=await ceremony.boundingBox();assert(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,JSON.stringify(box));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(width>=1000)assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2));
  if(width===1440)assert.equal(await page.evaluate(()=>window.tvAudioStarts),0);
  else await page.waitForFunction(()=>window.tvAudioStarts===1);
  if(reducedMotion==="reduce"){
   assert.equal(await ceremony.locator(".tv-survival-monster").evaluate(el=>getComputedStyle(el).animationName),"none");
   await page.screenshot({path:"tv-action-preview/survival/survival-"+width+"x"+height+"-reduced.png",fullPage:true});
  }else{
   await until(1040);
   await page.screenshot({path:"tv-action-preview/survival/survival-"+width+"x"+height+"-charge.png",fullPage:true});
   await until(1850);
   await page.screenshot({path:"tv-action-preview/survival/survival-"+width+"x"+height+"-pulse.png",fullPage:true});
   await until(3100);
   await page.screenshot({path:"tv-action-preview/survival/survival-"+width+"x"+height+"-result.png",fullPage:true});
  }
  await ceremony.waitFor({state:"hidden",timeout:8500});
  const measured=await page.evaluate(()=>window.tvCeremonyTimeline[0]);const elapsed=measured.end-measured.start;
  assert(elapsed>=4900&&elapsed<=6500,"Visible survival duration "+elapsed);
  if(reducedMotion!=="reduce"){assert(measured.max.monster>.8&&measured.max.aura>.3&&measured.max.title>.95,JSON.stringify(measured));assert(measured.separated,"No fully readable frame separated the Titan and title");}
  const rankings=page.getByRole("region",{name:"Final scores ceremony"});await rankings.waitFor({timeout:3000});await rankings.waitFor({state:"hidden",timeout:8500});
  assert(await page.locator(".match-board").isVisible());assert(await page.getByText("Titan survived · 3 HP left").isVisible());
  assert.equal(await page.locator("dialog[open]").count(),0);
  assert(!(await page.locator("body").innerText()).includes("PRIVATE_"));
  await page.screenshot({path:"tv-action-preview/survival/survival-"+width+"x"+height+"-standings.png",fullPage:true});
  if(width===1440){await context.close();continue} // focused video ends before reconnect
  else if(width===1280){
   failure=true;await page.getByText("Connection interrupted · Reconnecting…").waitFor({timeout:18000});
   failure=false;await page.locator(".tv-monster").waitFor({timeout:15000});
   assert.equal(await ceremony.count(),0);assert.equal(await page.locator(".tv-boss-bigbang").count(),0);
   assert.equal(await page.evaluate(()=>window.tvAudioStarts),1);
   assert(await page.getByRole("button",{name:"Effects off"}).isVisible());
   await page.reload();await page.locator(".tv-monster").waitFor();assert.equal(await ceremony.count(),0);
  }
  await context.close();
 }
}finally{await browser.close()}
