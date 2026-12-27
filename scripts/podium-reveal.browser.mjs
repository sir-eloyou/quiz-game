import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("podium-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]}),base="http://127.0.0.1:3000";
try{
 for(const width of [375,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference",recordVideo:{dir:"podium-audit",size:{width:Math.min(width,1440),height:900}}});
  await ctx.addInitScript(()=>{
    const created=new WeakSet();window.__podiumAudio={count:0};
    const original=AudioContext.prototype.createBuffer;
    AudioContext.prototype.createBuffer=function(ch,n,r){const result=original.call(this,ch,n,r);if(ch===1&&n===Math.round(this.sampleRate*2.1))created.add(result);return result};
    const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){if(created.has(this.buffer))window.__podiumAudio.count++;return start.apply(this,args)};
  });
  await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(22000);
  await page.goto(base+"/demo?mode=classic");
  await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
  await page.getByRole("button",{name:"Cinematic ranks on"}).click();await page.getByRole("button",{name:/Start game/}).click();
  for(let i=0;i<5;i++){
    const reveal=page.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();await page.waitForTimeout(i===0?5500:2500);await reveal.click();
    if(i<4)await page.getByRole("button",{name:/Next question/}).click();
  }
  await page.waitForTimeout(1500); // emulate normal final-answer review, allowing local model warmup
  await page.getByRole("button",{name:/Show podium/}).click();
  const panel=page.locator(".podium-reveal"),cinema=page.locator(".podium-cinema[open]");await cinema.waitFor();
  let previousSize=0;
  for(const [rank,n] of [[3,0],[2,1],[1,2]]){
    const stage=page.locator('.podium-cinema[open][data-stage="rank-'+rank+'"][data-docking="false"]');
    await stage.waitFor();
    await page.waitForTimeout(450);
    const metrics=await stage.evaluate(el=>{
      const rect=x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}};
      const h=el.querySelector(".spotlight-character"),t=el.querySelector(".spotlight-trophy .podium-trophy");
      return {hero:rect(h),trophy:t?rect(t):null,seats:el.querySelectorAll(".reveal-podium-seat[data-visible=true]").length,underlying:document.querySelectorAll(".rank-standings").length};
    });
    const bounds=metrics.hero;
    assert.ok(bounds.width>=160,"spotlight character must be visibly larger than pedestal");
    assert.ok(bounds.width>=previousSize,"champion largest");previousSize=bounds.width;
    assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=900+1,"hero fully on screen");
    assert.equal(metrics.seats,n);assert.equal(metrics.underlying,0,"do not show winners early");
    if(rank===1){const trophy=metrics.trophy;assert.ok(trophy&&trophy.width>=60&&trophy.y>=0&&trophy.bottom<=bounds.y+4,"large trophy must be clearly overhead");}
    console.log("SPOTLIGHT",width,rank,JSON.stringify(metrics));
    await page.screenshot({path:"podium-audit/"+width+"-spotlight-rank-"+rank+".png"});
  }
  await page.locator('.podium-cinema[open][data-stage="complete"]').waitFor();
  assert.equal(await cinema.locator(".reveal-podium-seat[data-visible=true]").count(),3);
  assert.equal(await cinema.locator(".podium-confetti").count(),1);
  await page.screenshot({path:"podium-audit/"+width+"-final-screen.png"});
  await cinema.waitFor({state:"hidden"});
  assert.equal(await panel.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]").count(),3);
  assert.equal(await page.evaluate(()=>window.__podiumAudio.count),1,"applause played once after audio gesture");
  await page.getByRole("button",{name:"Effects on"}).click();
  await panel.getByRole("button",{name:"Replay podium"}).click();
  await cinema.waitFor();await cinema.getByRole("button",{name:"Skip reveal"}).click();
  await cinema.waitFor({state:"hidden"});
  assert.equal(await page.evaluate(()=>window.__podiumAudio.count),1,"muted replay must not play applause");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await ctx.close();
 }
 // Reduced-motion equivalent: no moving spotlight or confetti, all actual winners readable.
 const reduced=await browser.newContext({viewport:{width:375,height:900},reducedMotion:"reduce"});
 await reduced.addInitScript(()=>localStorage.setItem("quiz-sound","off"));
 await reduced.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const p=await reduced.newPage();await p.goto(base+"/demo?mode=classic");await p.getByRole("button",{name:"Cinematic ranks on"}).click();await p.getByRole("button",{name:/Start game/}).click();
 for(let i=0;i<5;i++){await p.getByRole("button",{name:/Reveal answers/}).click();if(i<4)await p.getByRole("button",{name:/Next question/}).click();}
 await p.getByRole("button",{name:/Show podium/}).click();
 const d=p.locator('.podium-cinema[open][data-stage="complete"]');await d.waitFor();
 assert.equal(await d.locator(".spotlight-character").count(),0);assert.equal(await d.locator(".podium-confetti").count(),0);
 assert.equal(await d.locator(".reveal-podium-seat[data-visible=true]").count(),3);
 await p.screenshot({path:"podium-audit/375-reduced-motion.png"});await d.waitFor({state:"hidden"});await reduced.close();
}finally{await browser.close();}

