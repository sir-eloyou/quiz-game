import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("podium-audit",{recursive:true});const browser=await chromium.launch({args:["--no-sandbox"]}),base="http://127.0.0.1:3000";
try{
 for(const [width,height] of [[375,900],[622,420],[768,900],[1440,900]].filter(([w])=>!process.env.STADIUM_WIDTH||String(w)===process.env.STADIUM_WIDTH))for(const mode of ["classic","racing","boss","tug"]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",...(width===1440?{recordVideo:{dir:"podium-audit/video-"+mode,size:{width,height}}}:{})});
  await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(25000);await p.goto(base+"/demo?mode="+mode);
  await p.getByRole("button",{name:"Cinematic ranks on"}).click();await p.getByRole("button",{name:/Start game/}).click();
  for(let i=0;i<5;i++){
    const reveal=p.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();await p.waitForTimeout(i===0?4500:1500);await reveal.click();
    if(i<4)await p.getByRole("button",{name:/Next question/}).click();
  }
  await p.getByRole("button",{name:/Show podium/}).click();
  const d=p.locator(".podium-cinema[open]");await d.waitFor();
  for(const rank of [3,2,1]){
    const lit=p.locator(`.podium-cinema[open][data-lighting="${rank}"]`);await lit.waitFor();
    const leadProof=await lit.evaluate((el,rank)=>({hero:el.querySelectorAll('.reveal-podium-seat[data-rank="'+rank+'"][data-visible=true]').length,light:el.querySelectorAll('.stadium-rank-spotlight[data-rank="'+rank+'"][data-active=true]').length,beams:el.querySelectorAll(".champion-beam").length}),rank);
    assert.equal(leadProof.hero,0);assert.equal(leadProof.light,1);if(rank===1)assert.equal(leadProof.beams,2);
    await p.screenshot({path:`podium-audit/${mode}-${width}-light-${rank}.png`});
    const stage=p.locator(`.podium-cinema[open][data-stage="rank-${rank}"]`);await stage.waitFor();await p.waitForTimeout(850);
    // The next light may already be active during the current hero hold.
    // Confirm the revealed hero and its persistent light on the stable dialog.
    const shown=await d.evaluate((el,rank)=>({hero:el.querySelectorAll('.reveal-podium-seat[data-rank="'+rank+'"][data-visible=true]').length,light:el.querySelectorAll('.stadium-rank-spotlight[data-rank="'+rank+'"][data-revealed=true]').length}),rank);assert.equal(shown.hero,1);assert.equal(shown.light,1);
    await p.screenshot({path:`podium-audit/${mode}-${width}-rank-${rank}.png`});
  }
  await p.locator('.podium-cinema[open][data-stage="complete"]').waitFor();
  assert.equal(await d.locator(".stadium-rank-spotlight[data-revealed=true]").count(),3);
  assert.equal(await d.locator(".direct-podium-character").count(),3);
  const bounds=await d.locator(".direct-podium-character").evaluateAll(rows=>rows.map(r=>{const b=r.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,b:b.bottom,canvas:!!r.querySelector("canvas")}}));
  assert.ok(bounds.every(b=>b.x>=0&&b.y>=0&&b.x+b.w<=width+1&&b.b<=height+1));
  const labelGeometry=await d.evaluate(el=>{const box=x=>{const b=x.getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right}};const banner=el.querySelector(".direct-stage-banner"),score=banner.querySelector("p"),title=banner.querySelector("h2"),trophy=el.querySelector('.direct-podium [data-rank="1"] .podium-trophy');return {score:score.textContent,title:title.textContent,scoreBox:box(score),titleBox:box(title),trophyBox:box(trophy),pedestals:Array.from(el.querySelectorAll(".podium-pedestal")).map(box)}});
  assert.match(labelGeometry.score,/\d[\d,]* points/);assert.ok(labelGeometry.title.length>0);
  assert.ok(labelGeometry.titleBox.bottom<=labelGeometry.scoreBox.top+1,"winner title and score do not overlap");
  assert.ok(labelGeometry.scoreBox.bottom+2<=labelGeometry.trophyBox.top,"trophy never hides or touches score");
  assert.ok(labelGeometry.scoreBox.top>=0&&labelGeometry.trophyBox.bottom<=height+1,"score and trophy visible");
  assert.ok(labelGeometry.pedestals.every(b=>b.bottom<=height+1),"podium scores visible in viewport");
  console.log("STADIUM",mode,width,height,JSON.stringify({hero:bounds,...labelGeometry}));
  await p.screenshot({path:`podium-audit/${mode}-${width}-stadium.png`});
  await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});await ctx.close();
 }
}finally{await browser.close();}
