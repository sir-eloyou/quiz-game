import {clickHostSecondary} from "./host-control-helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("podium-audit",{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}),base=process.env.TEST_BASE_URL||"http://127.0.0.1:3000";
try{
 for(const width of (process.env.REDUCED_ONLY==="1"?[]:[375,768,1440])){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference",recordVideo:{dir:"podium-audit",size:{width:Math.min(width,1440),height:900}}});
  await ctx.addInitScript(()=>{
    const created=new WeakSet();window.__podiumAudio={count:0,block:false,stops:0};
    const original=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=function(data,...args){return original.call(this,data,...args).then(buf=>{if(buf.numberOfChannels===1&&buf.duration>11.3&&buf.duration<11.9)created.add(buf);return buf})};
    const state=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state');
    const resume=AudioContext.prototype.resume;
    Object.defineProperty(AudioContext.prototype,'state',{get(){return window.__podiumAudio.block?'suspended':state.get.call(this)}});
    AudioContext.prototype.resume=function(){return window.__podiumAudio.block?new Promise(()=>{}):resume.call(this)};
    const stop=AudioBufferSourceNode.prototype.stop;AudioBufferSourceNode.prototype.stop=function(...args){if(created.has(this.buffer))window.__podiumAudio.stops++;return stop.apply(this,args)};
    const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){if(created.has(this.buffer))window.__podiumAudio.count++;return start.apply(this,args)};
  });
  await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(22000);
  await page.goto(base+"/demo?mode=classic");
  await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
  await clickHostSecondary(page,"Automatic round focus on");await page.getByRole("button",{name:/Start game/}).click();
  for(let i=0;i<5;i++){
    const reveal=page.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();await page.waitForTimeout(i===0?5500:2500);await reveal.click();
    if(i<4)await page.getByRole("button",{name:/Next question/}).click();
  }
  await page.waitForTimeout(1500); // emulate normal final-answer review, allowing local model warmup
  await page.evaluate(()=>{
   window.__podiumLead={};window.__podiumStages={};
   const watch=new MutationObserver(()=>{
    const el=document.querySelector(".podium-cinema[open]");if(!el)return;
    const rank=Number(el.dataset.lighting),shown=el.querySelectorAll(".reveal-podium-seat[data-visible=true]").length;
    if([1,2,3].includes(rank)&&!window.__podiumLead[rank])window.__podiumLead[rank]={hero:el.querySelectorAll('.reveal-podium-seat[data-rank="'+rank+'"][data-visible=true]').length,light:el.querySelectorAll('.stadium-rank-spotlight[data-rank="'+rank+'"][data-active=true]').length,beams:el.querySelectorAll(".champion-beam").length};
    const stage=el.dataset.stage;if(stage?.startsWith("rank-")&&window.__podiumStages[stage]===undefined)window.__podiumStages[stage]=shown;
   });watch.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["data-lighting","data-stage","data-visible","data-active","data-revealed","open"]});
  });
  await page.getByRole("button",{name:/Show podium/}).click();
  const panel=page.locator(".podium-reveal"),cinema=page.locator(".podium-cinema[open]");await cinema.waitFor();
  let previousSize=0, settled=new Map();
  for(const [rank,n] of [[3,1],[2,2],[1,3]]){
    const lit=page.locator('.podium-cinema[open][data-lighting="'+rank+'"]');
    await page.waitForFunction(rank=>!!window.__podiumLead[rank],rank);
    const leadProof=await page.evaluate(rank=>window.__podiumLead[rank],rank);
    assert.equal(leadProof.hero,0,"spotlight precedes its hero");assert.equal(leadProof.light,1);if(rank===1)assert.equal(leadProof.beams,2);
    if(await lit.count())await page.screenshot({path:"podium-audit/"+width+"-spotlight-before-"+rank+".png"});
    await page.waitForFunction(rank=>window.__podiumStages["rank-"+rank]!==undefined,rank);
    assert.equal(await page.evaluate(rank=>window.__podiumStages["rank-"+rank],rank),n,"observed exact sequential hero count");
    await cinema.locator('.reveal-podium-seat[data-rank="'+rank+'"][data-visible=true]').waitFor();
    await page.waitForTimeout(1000);
    const metrics=await cinema.evaluate((el,rank)=>{
      const rect=x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}};
      const seat=el.querySelector('.reveal-podium-seat[data-rank="'+rank+'"]'),h=seat.querySelector(".direct-podium-character"),t=seat.querySelector(".podium-trophy");
      const heroes=Array.from(el.querySelectorAll(".direct-podium-character")).map(x=>({rank:x.closest(".reveal-podium-seat").dataset.rank,rect:rect(x)}));
      return {hero:rect(h),trophy:t?rect(t):null,pedestal:rect(seat.querySelector(".podium-pedestal")),heroes,seats:el.querySelectorAll(".reveal-podium-seat[data-visible=true]").length,banner:rect(el.querySelector('.direct-stage-banner')),score:rect(el.querySelector('.direct-stage-banner p')),light:el.querySelectorAll('.stadium-rank-spotlight[data-rank="'+rank+'"][data-revealed=true]').length,placeholders:el.querySelectorAll('.podium-placeholder').length,underlying:document.querySelectorAll(".rank-standings").length};
    },rank);
    const bounds=metrics.hero;
    assert.ok(bounds.width>=Math.min(300,width*.22),"hero should fill its own podium column");
    assert.ok(bounds.width>=previousSize,"champion largest");previousSize=bounds.width;
    assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=900+1,"hero fully on screen");
    assert.ok(bounds.x>=metrics.pedestal.x-1&&bounds.x+bounds.width<=metrics.pedestal.x+metrics.pedestal.width+1,"hero stays on its own step");
    assert.ok(metrics.seats>=n);assert.equal(metrics.light,1);assert.equal(metrics.underlying,0,"do not show winners early");
    assert.equal(metrics.placeholders,0);
    if(rank===1){const trophy=metrics.trophy;assert.ok(trophy&&trophy.width>=42&&trophy.y>=0&&trophy.bottom<=bounds.y+4&&trophy.y>=metrics.score.bottom+2,"trophy overhead and below score label");}
    for(const h of metrics.heroes){if(settled.has(h.rank))assert.ok(Math.abs(h.rect.width-settled.get(h.rank))<2,"previous heroes never shrink");settled.set(h.rank,h.rect.width);}
    console.log("STEP",width,rank,JSON.stringify(metrics));
    await page.screenshot({path:"podium-audit/"+width+"-step-rank-"+rank+".png"});
  }
  await page.locator('.podium-cinema[open][data-stage="complete"]').waitFor();
  assert.equal(await cinema.locator(".reveal-podium-seat[data-visible=true]").count(),3);
  assert.equal(await cinema.locator(".podium-confetti").count(),1);
  assert.equal(await cinema.locator(".stadium-rank-spotlight[data-revealed=true]").count(),3);
  await page.screenshot({path:"podium-audit/"+width+"-final-screen.png"});
  await page.waitForTimeout(800);
  assert.equal(await cinema.isVisible(),true,"final podium holds until Return");
  await cinema.getByRole("button",{name:"Return to results"}).click();await cinema.waitFor({state:"hidden"});
  assert.equal(await panel.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]").count(),3);
  assert.equal(await page.evaluate(()=>window.__podiumAudio.count),1,"applause played once after audio gesture");
  let expectedCount=1;
  if(width===1440){
    // Simulate blocked autoplay; public controls must permit an explicit retry.
    await page.evaluate(()=>window.__podiumAudio.block=true);
    await panel.getByRole("button",{name:"Replay podium"}).click();await cinema.waitFor();
    await cinema.getByRole("button",{name:"Skip reveal"}).click();
    await cinema.getByText("Tap Play applause to enable sound.").waitFor();
    assert.equal(await page.evaluate(()=>window.__podiumAudio.count),1);
    await page.evaluate(()=>window.__podiumAudio.block=false);
    await cinema.getByRole("button",{name:"Play applause"}).click();
    await cinema.getByRole("button",{name:"Replay applause"}).waitFor();
    assert.equal(await page.evaluate(()=>window.__podiumAudio.count),2);
    await cinema.getByRole("button",{name:"Effects on"}).click();
    assert.equal(await cinema.getByRole("button",{name:"Replay applause"}).isDisabled(),true);
    assert.ok(await page.evaluate(()=>window.__podiumAudio.stops)>0);
    await cinema.getByRole("button",{name:"Return to results"}).click();await cinema.waitFor({state:"hidden"});expectedCount=2;
  }else await clickHostSecondary(page,"Effects on");
  await panel.getByRole("button",{name:"Replay podium"}).click();
  await cinema.waitFor();await cinema.getByRole("button",{name:"Skip reveal"}).click();await cinema.getByRole("button",{name:"Return to results"}).click();
  await cinema.waitFor({state:"hidden"});
  assert.equal(await page.evaluate(()=>window.__podiumAudio.count),expectedCount,"muted replay must not play applause");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await ctx.close();
 }
 // Reduced-motion equivalent: no moving spotlight or confetti, all actual winners readable.
 const reduced=await browser.newContext({viewport:{width:375,height:900},reducedMotion:"reduce"});
 await reduced.addInitScript(()=>localStorage.setItem("quiz-sound","off"));
 await reduced.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const p=await reduced.newPage();await p.goto(base+"/demo?mode=classic");await clickHostSecondary(p,"Automatic round focus on");await p.getByRole("button",{name:/Start game/}).click();
 for(let i=0;i<5;i++){await p.getByRole("button",{name:/Reveal answers/}).click();if(i<4)await p.getByRole("button",{name:/Next question/}).click();}
 await p.getByRole("button",{name:/Show podium/}).click();
 const d=p.locator('.podium-cinema[open][data-stage="complete"]');await d.waitFor();
 assert.equal(await d.locator(".direct-podium-character").count(),3);assert.equal(await d.locator(".direct-podium-pop").evaluateAll(rows=>rows.some(r=>r.getAnimations().length)),false);assert.equal(await d.locator(".podium-confetti").count(),0);
 assert.equal(await d.locator(".reveal-podium-seat[data-visible=true]").count(),3);
 await p.screenshot({timeout:90000,path:"podium-audit/375-reduced-motion.png"});await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});await reduced.close();
}finally{await browser.close();}

