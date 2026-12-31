import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const base=process.env.BINGO_BASE||"http://127.0.0.1:3579";
await fs.mkdir("bingo-balance-preview",{recursive:true});
try{
 for(const [width,height] of [[390,844],[820,1180],[1024,768],[1280,800],[1600,660],[1920,1080]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.clock.install();await page.goto(base+"/demo?mode=bingo");
  await page.getByRole("button",{name:/Start game/}).click();
  const reveal=page.getByRole("button",{name:/Reveal answers/});await reveal.waitFor({timeout:20000});
  await page.clock.fastForward(30000);await reveal.click();
  const dialog=page.locator("dialog.rank-ceremony[open]");await dialog.waitFor();
  const spot=dialog.locator(".cq-bingo-spotlight:has(.cq-spot-grid)");await spot.waitFor({timeout:20000});
  await dialog.getByRole("button",{name:"Everyone",exact:true}).click();
  const metrics=await dialog.evaluate(d=>{
   const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};
   const frame=d.querySelector(".cq-bingo-leader-layout"),spot=frame.querySelector(".cq-bingo-spotlight"),ranks=frame.querySelector(".cq-bingo-rank-content"),grid=ranks.querySelector(".rank-grid");
   return {dialogWidth:d.clientWidth,scrollWidth:d.scrollWidth,frame:box(frame),spot:box(spot),ranks:box(ranks),columns:getComputedStyle(grid).gridTemplateColumns.trim().split(" ").filter(Boolean).length,
    spotOverflow:getComputedStyle(spot).overflowY,rows:[...grid.querySelectorAll(".rank-row")].map(box)};
  });
  assert.ok(metrics.scrollWidth<=metrics.dialogWidth+1,"no horizontal dialog overflow "+width);
  assert.ok(metrics.spot.x>=metrics.frame.x-1&&metrics.spot.right<=metrics.frame.right+1,"spotlight inside frame");
  assert.ok(metrics.ranks.right<=metrics.frame.right+1,"rankings inside frame");
  assert.ok(metrics.spotOverflow!=="auto"&&metrics.spotOverflow!=="scroll","no nested spotlight scroller");
  assert.ok(metrics.rows.length>=5,"everyone view has rows");
  if(width>=1024)assert.ok(metrics.ranks.x>=metrics.spot.right-1,"desktop columns separated");
  else if(width===390)assert.ok(metrics.ranks.y>=metrics.spot.bottom-1,"phone stacks");
  for(const row of metrics.rows)assert.ok(row.x>=metrics.ranks.x-1&&row.right<=metrics.ranks.right+1,"rank row stays inside panel");
  if(width===1600||width===820){
   await dialog.evaluate(d=>{const f=d.querySelector(".cq-bingo-leader-layout");d.scrollTop+=f.getBoundingClientRect().top-12});
   await page.screenshot({path:"bingo-balance-preview/"+width+".png"});
  }
  assert.deepEqual(errors,[]);console.log("PASS",width,height,metrics.columns,"columns");await ctx.close();
 }
}finally{await browser.close()}
