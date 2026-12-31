import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const base=process.env.BINGO_BASE||"http://127.0.0.1:3579";
try{
 for(const width of [320,390,1280,1777]){
  const ctx=await browser.newContext({viewport:{width,height:width===1777?592:850},reducedMotion:"reduce"});
  const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  for(const route of ["/demo","/demo/student"]){
   await page.goto(base+route+"?mode=classic");
   const group=page.getByRole("group",{name:"Demo play style"});
   await group.getByRole("button",{name:"Bingo",exact:true}).waitFor();
   const buttons=group.getByRole("button");
   assert.equal(await buttons.count(),5);
   const metrics=await buttons.evaluateAll(els=>els.map(el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width,radius:parseFloat(getComputedStyle(el).borderRadius),background:getComputedStyle(el).backgroundColor})));
   assert.ok(metrics.every(m=>m.height>=44&&m.radius>0),"all modes have rounded, touch-sized buttons");
   assert.ok(Math.max(...metrics.map(m=>m.width))-Math.min(...metrics.map(m=>m.width))<=2,"equal button widths");
   assert.notEqual(metrics[0].background,metrics[1].background,"selected button is distinct");
   await group.getByRole("button",{name:"Bingo",exact:true}).click();
   await page.waitForURL("**/*mode=bingo*");
   assert.equal(await group.getByRole("button",{name:"Bingo",exact:true}).getAttribute("aria-pressed"),"true");
  }
  await page.goto(base+"/demo?mode=bingo");
  await page.clock.install();
  await page.getByRole("button",{name:/Start game/}).click();
  const reveal=page.getByRole("button",{name:/Reveal answers/});
  await reveal.waitFor({timeout:20000});
  // Let simulated students answer before revealing; zero progress has no card.
  await page.clock.fastForward(30000);await reveal.click();
  const spot=page.getByRole("complementary",{name:"Bingo card spotlight"}).filter({has:page.locator(".cq-spot-grid")}).first();
  await spot.waitFor({timeout:20000});
  assert.ok(await spot.locator(".cq-spot-name").innerText());
  assert.equal(await spot.locator(".cq-spot-grid span").count(),25);
  const dialog=page.locator("dialog.rank-ceremony[open]");
  await dialog.waitFor();
  await dialog.evaluate(el=>{el.scrollTop=0});
  if(width<=760){
   const heading=dialog.locator(".rank-heading");
   const title=await heading.locator("h2").boundingBox();
   const boxes=await Promise.all([5,10,9999].map(async n=>heading.getByRole("button",{name:n===9999?"Everyone":"Top "+n,exact:true}).boundingBox()));
   assert.ok(title&&boxes.every(Boolean),"title and all view controls visible");
   assert.ok(boxes.every(b=>b.y>=title.y+title.height+4),"view controls sit below title");
   assert.ok(Math.max(...boxes.map(b=>b.y))-Math.min(...boxes.map(b=>b.y))<=1,"view controls share a row");
   assert.ok(Math.max(...boxes.map(b=>b.width))-Math.min(...boxes.map(b=>b.width))<=2,"view controls have equal widths");
   for(const name of ["Top 5","Top 10","Everyone"]){
    const button=heading.getByRole("button",{name,exact:true});
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"),"true");
   }
   const climber=dialog.locator(".rank-signal");
   if(await climber.count()){
    const box=await climber.boundingBox();
    assert.ok(box&&box.y>=Math.max(...boxes.map(b=>b.y+b.height))+6,"climber sits below controls");
   }
  }
  const outlined=spot.locator('[data-line="true"]');
  assert.equal(await outlined.count(),5,"closest line has five outlined squares");
  const lit=await page.locator("dialog.rank-ceremony[open] .cq-bingo-letters [data-near=true]").count();
  const meter=dialog.getByRole("progressbar",{name:"Closest Bingo line"});
  await meter.waitFor();
  assert.equal(lit,Number(await meter.getAttribute("aria-valuenow"))/20,"BINGO progress matches the room's closest line");
  const percent=Number(await meter.getAttribute("aria-valuenow"));
  const cardProgress=await spot.locator(".cq-spot-distance").innerText();
  assert.ok(percent>=20&&cardProgress.includes(percent+"%"),"spotlight matches the BINGO meter");
  const litPattern=await dialog.locator(".cq-bingo-letters b").evaluateAll(els=>els.map(e=>e.getAttribute("data-near")==="true"));
  assert.deepEqual(litPattern,[0,1,2,3,4].map(i=>i<lit),"BINGO fills from B to O");
  if(width===1777){
   const first=dialog.locator(".cq-bingo-rank-content .rank-row").first();
   const visible=await first.evaluate(el=>{
    const r=el.getBoundingClientRect(),d=el.closest("dialog").getBoundingClientRect();
    return Math.min(r.bottom,d.bottom)-Math.max(r.top,d.top);
   });
   assert.ok(visible>=40,"first leaderboard row is visible on short desktop screens");
   const scroller=await dialog.locator(".cq-bingo-rank-content .ceremony-scroll").evaluate(el=>getComputedStyle(el).overflowY);
   assert.equal(scroller,"visible","no collapsed nested leaderboard scroller");
  }
  const frame=spot.locator("..");
  const cardBox=await spot.boundingBox();
  const rowBox=await frame.locator(".cq-bingo-rank-content .rank-row").first().boundingBox();
  assert.ok(cardBox&&rowBox&&(width<=760?rowBox.y>=cardBox.y+cardBox.height-1:rowBox.x>=cardBox.x+cardBox.width-1),"spotlight and ranks do not overlap");
  const progress=page.getByRole("progressbar",{name:"Closest Bingo line"}).first();
  await progress.waitFor();
  const value=Number(await progress.getAttribute("aria-valuenow"));
  assert.ok(value>=0&&value<=100&&value%20===0);

  assert.deepEqual(errors,[]);
  await ctx.close();console.log("PASS demo style and first-reveal named spotlight",width);
 }
}finally{await browser.close()}
