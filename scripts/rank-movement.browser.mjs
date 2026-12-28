import {clickHostSecondary} from "./host-control-helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("rank-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]}),base="http://127.0.0.1:3000";
try{
 for(const width of [375,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:width===375?"reduce":"no-preference"});
  await context.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const page=await context.newPage();page.setDefaultTimeout(22000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/demo?mode=classic");
  await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
  await clickHostSecondary(page,"Automatic round focus on");await page.getByRole("button",{name:/Start game/}).click();
  let climbed=false;
  for(let round=0;round<5;round++){
   const reveal=page.getByRole("button",{name:/Reveal answers/}); await reveal.waitFor();
   // Demo players answer on a timed synthetic schedule. Do not reveal before their responses arrive.
   await page.waitForTimeout(round===0?15100:11000);await reveal.click();
   const board=page.locator(".rank-standings");await board.waitFor();
   const signal=board.locator(".rank-signal");
   const moveText=await signal.count()?await signal.innerText():"";
   const gain=Number(moveText.match(/climbed (\d+)/)?.[1]||0);
   if(gain>0&&(width!==1440||gain>=3)){
    climbed=true;
    await board.screenshot({path:"rank-audit/"+width+"-rank-rise.png"});
    if(width===1440){
      await board.locator(".rank-overview-label").waitFor({timeout:4000});
      assert.equal(await board.locator(".rank-row").count(),30);
      await board.screenshot({path:"rank-audit/"+width+"-frame-1400ms.png"});
      await board.locator(".rank-overview-label").waitFor({state:"hidden",timeout:7000});
      await board.screenshot({path:"rank-audit/"+width+"-frame-restored.png"});
      assert.equal(await board.locator(".rank-overview-label").count(),0);
      assert.equal(await board.locator(".rank-row").count(),5);
    }else{
      await page.waitForTimeout(1600);
      assert.equal(await board.locator(".rank-overview-label").count(),0);
    }
    await board.getByRole("button",{name:"Everyone",exact:true}).click();
    assert.equal(await board.locator(".rank-row").count(),30);
    assert.equal(await board.getByRole("button",{name:"Everyone",exact:true}).getAttribute("aria-pressed"),"true");
    await board.screenshot({path:"rank-audit/"+width+"-whole-board.png"});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await board.getByRole("button",{name:"Top 5",exact:true}).click();
    assert.equal(await board.locator(".rank-row").count(),5);
    break;
   }
   if(round<4)await page.getByRole("button",{name:/Next question/}).click();
  }
  assert.ok(climbed,"synthetic rank movement should occur within five rounds");
  assert.deepEqual(errors,[]);
  await context.close();
 }
}finally{await browser.close();}
