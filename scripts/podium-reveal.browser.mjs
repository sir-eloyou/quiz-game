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
  await page.getByRole("button",{name:"Cinematic ranks on"}).click();
   await page.getByRole("button",{name:/Start game/}).click();
  for(let i=0;i<5;i++){
    const reveal=page.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();await page.waitForTimeout(i===0?5500:2500);await reveal.click();
    if(i<4)await page.getByRole("button",{name:/Next question/}).click();
  }
  await page.getByRole("button",{name:/Show podium/}).click();
  const panel=page.locator(".podium-reveal");await panel.waitFor();
  for(const [stage,n] of [["rank-3",1],["rank-2",2],["complete",3]]){
    await page.locator('.podium-reveal[data-stage="'+stage+'"]').waitFor();
    assert.equal(await panel.locator(".reveal-podium-seat[data-visible=true]").count(),n);
    if(n<3)assert.equal(await page.locator(".rank-standings").count(),0,"do not show winners early");
    await panel.screenshot({path:"podium-audit/"+width+"-"+stage+".png"});
  }
  assert.equal(await panel.getByRole("img",{name:"Champion trophy"}).count(),1);
  assert.equal(await panel.locator(".podium-confetti").count(),1);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>window.__podiumAudio.count),1,"applause played once after audio gesture");
  await page.getByRole("button",{name:"Effects on"}).click();
  await panel.getByRole("button",{name:"Replay podium"}).click();
  await panel.getByRole("button",{name:"Skip reveal"}).click();
  await page.locator('.podium-reveal[data-stage="complete"]').waitFor();
  assert.equal(await page.evaluate(()=>window.__podiumAudio.count),1,"muted replay must not play applause");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await ctx.close();
 }
}finally{await browser.close();}
