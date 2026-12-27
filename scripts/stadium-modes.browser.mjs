import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("podium-audit",{recursive:true});const browser=await chromium.launch({args:["--no-sandbox"]}),base="http://127.0.0.1:3000";
try{
 for(const width of [375,1440])for(const mode of ["classic","racing","boss","tug"]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference"});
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
    const stage=p.locator(`.podium-cinema[open][data-stage="rank-${rank}"]`);await stage.waitFor();await p.waitForTimeout(850);
    assert.equal(await d.locator(`.stadium-rank-spotlight[data-rank="${rank}"][data-active=true]`).count(),1);
    await p.screenshot({path:`podium-audit/${mode}-${width}-rank-${rank}.png`});
  }
  await p.locator('.podium-cinema[open][data-stage="complete"]').waitFor();
  assert.equal(await d.locator(".stadium-rank-spotlight[data-revealed=true]").count(),3);
  assert.equal(await d.locator(".direct-podium-character").count(),3);
  const bounds=await d.locator(".direct-podium-character").evaluateAll(rows=>rows.map(r=>{const b=r.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,b:b.bottom,canvas:!!r.querySelector("canvas")}}));
  assert.ok(bounds.every(b=>b.x>=0&&b.y>=0&&b.x+b.w<=width+1&&b.b<=901));
  console.log("STADIUM",mode,width,JSON.stringify(bounds));
  await p.screenshot({path:`podium-audit/${mode}-${width}-stadium.png`});
  await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});await ctx.close();
 }
}finally{await browser.close();}
