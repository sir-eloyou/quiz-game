import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir("tv-action-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const ticket="55555555-5555-4555-8555-555555555555";
try{
 for(const [width,height,reducedMotion] of [[1280,720,"no-preference"],[1440,810,"no-preference"],[1920,1080,"no-preference"],[390,844,"reduce"]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion,...(width===1440?{recordVideo:{dir:"tv-action-preview/bigbang-video",size:{width,height}}}:{})});
  await context.addInitScript(()=>{window.tvCeremonyTimeline=[];let current=null;const sample=()=>{if(!current)return;const elements={monster:".tv-boss-final-monster",bloom:".tv-boss-bloom",ring:".tv-boss-shockwaves i",shard:".tv-boss-shards i",title:".tv-boss-celebration-content"};for(const [key,selector] of Object.entries(elements)){const el=document.querySelector(selector);if(el)current.max[key]=Math.max(current.max[key]||0,Number(getComputedStyle(el).opacity))}requestAnimationFrame(sample)};new MutationObserver(()=>{const node=document.querySelector(".tv-boss-bigbang,.tv-boss-survival");if(node&&!current){current={start:performance.now(),end:null,max:{}};window.tvCeremonyTimeline.push(current);requestAnimationFrame(sample)}else if(!node&&current){current.end=performance.now();current=null}}).observe(document,{childList:true,subtree:true})});
  let phase="open",hits=3;
  const feed=()=>({title:"Live game",mode:"Boss Battle",phase,round:2,total:4,left:18000,prompt:"What can we learn when we work together?",options:["PRIVATE_ANSWER"],key:"PRIVATE_KEY",players:[{name:"Player 1",hero:"fox",score:1000},{name:"Player 2",hero:"cat",score:800}],action:{kind:"boss",health:6,hits,roundHits:phase==="open"?0:3}});
  await context.route("**/rest/v1/rpc/**",route=>route.fulfill({status:route.request().method()==="OPTIONS"?204:200,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"*"},contentType:"application/json",body:route.request().method()==="OPTIONS"?"":JSON.stringify(feed())}));
  const page=await context.newPage();
  await page.goto("http://127.0.0.1:3000/watch#room:"+ticket);
  await page.locator(".tv-monster").waitFor({timeout:30000});
  const ceremony=page.locator(".tv-boss-bigbang");
  assert.equal(await ceremony.count(),0);
  await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-before.png",fullPage:true});
  phase="reveal";hits=6;
  await ceremony.waitFor();
  const start=await page.evaluate(()=>window.tvCeremonyTimeline[0]?.start??performance.now());
  const until=async(ms)=>{const now=await page.evaluate(()=>performance.now());await page.waitForTimeout(Math.max(0,ms-(now-start)))};
  assert.equal(await ceremony.locator(".tv-boss-shards i").count(),44);
  assert.equal(await ceremony.locator(".tv-boss-sparks i").count(),30);
  assert.equal(await ceremony.locator(".tv-boss-shockwaves i").count(),3);
  const geometry=await page.evaluate(()=>{const r=document.querySelector(".tv-boss-bigbang").getBoundingClientRect(),q=document.querySelector(".tv-question-card").getBoundingClientRect();return {top:r.top,bottom:r.bottom,qbottom:q.bottom,h:innerHeight,w:innerWidth,docw:document.documentElement.scrollWidth,doch:document.documentElement.scrollHeight}});
  assert(geometry.top>=geometry.qbottom-2,JSON.stringify(geometry));assert(geometry.docw<=geometry.w+2);
  if(width>=1000)assert(geometry.bottom<=geometry.h+2&&geometry.doch<=geometry.h+2,JSON.stringify(geometry));
  if(reducedMotion==="reduce"){
   assert.equal(await ceremony.locator(".tv-boss-final-monster").evaluate(el=>getComputedStyle(el).animationName),"none");
   assert.equal(await ceremony.locator(".tv-boss-celebration-content").evaluate(el=>getComputedStyle(el).opacity),"1");
   await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-reduced.png",fullPage:true});
  }else{
   await until(850);
   await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-charge.png",fullPage:true});
   await until(1570);
   await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-shockwave.png",fullPage:true});
   await until(2200);
   await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-debris.png",fullPage:true});
   await until(3400);
   await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-victory.png",fullPage:true});
  }
  assert(!(await page.locator("body").innerText()).includes("PRIVATE_"));
  await ceremony.waitFor({state:"hidden",timeout:8500});
  const measured=await page.evaluate(()=>window.tvCeremonyTimeline[0]);const elapsed=measured.end-measured.start;
  assert(elapsed>=4900&&elapsed<=6500,"Visible Big Bang duration "+elapsed);
  if(reducedMotion!=="reduce")for(const [name,min] of Object.entries({monster:.8,bloom:.45,ring:.5,shard:.55,title:.95}))assert(measured.max[name]>=min,"Rendered "+name+" peak "+measured.max[name]);
  assert(await page.locator(".match-board").isVisible());
  await page.screenshot({path:"tv-action-preview/bigbang-"+width+"x"+height+"-standings.png",fullPage:true});
  // Stop the recording before any reconnect/navigation blank.
  await context.close();
 }
}finally{await browser.close()}
