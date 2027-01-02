import {showDemoTV} from "./entry-controls.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:["--no-sandbox","--enable-unsafe-swiftshader"]});
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:3000";
try{
 for(const width of [320,390,768,820,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  const page=await ctx.newPage();await page.goto(base+"/demo?mode=tug");
  const picker=page.getByRole("group",{name:"Demo play style"});
  await picker.waitFor();assert.equal(await picker.getByRole("button").count(),5);
  assert.equal(await picker.getByRole("button",{name:"Tug of War"}).getAttribute("aria-pressed"),"true");
  await page.waitForFunction(()=>[...document.querySelectorAll(".game-scene-card img")].every(i=>i.complete&&i.naturalWidth>0));
  const bounds=await picker.locator(".game-scene-card").evaluateAll(cards=>cards.map(card=>{
   const box=card.getBoundingClientRect(),art=card.querySelector("img").getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(card.querySelector("span"));
   const text=range.getBoundingClientRect();
   return {width:box.width,inside:text.left>=box.left&&text.right<=box.right&&text.top>=art.bottom-1&&text.bottom<=box.bottom};
  }));
  assert.ok(bounds.every(item=>item.inside&&Math.abs(item.width-bounds[0].width)<1),"all five labels fit below their illustrations at "+width);
  if(process.env.PROOF_DIR)await picker.screenshot({path:process.env.PROOF_DIR+"/picker-"+width+".png"});
  const start=page.getByRole("button",{name:/Start game/}),tv=page.getByRole("button",{name:"Open demo TV"});
  await start.waitFor();
  const startPosition=()=>start.evaluate(el=>{const {x,y,width,height}=el.getBoundingClientRect();return {x:x+scrollX,y:y+scrollY,width,height}});
  const before=await startPosition();
  await showDemoTV(page);
  assert.deepEqual(await startPosition(),before,"Opening TV must not move Start");
  await tv.waitFor();
  const [popup]=await Promise.all([ctx.waitForEvent("page"),tv.click()]);
  await popup.locator(".tv-brand img").waitFor();assert.equal(await popup.locator(".tv-brand img").getAttribute("src"),"/covenant-path.svg");
  await popup.locator(".tv-title h1").waitFor({timeout:20000});
  assert.ok(await popup.locator(".tv-live-label[data-demo=true]").isVisible());
  assert.ok(await popup.locator(".tv-title h1").getByText(/Tug of War/).isVisible());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await ctx.close();console.log("PASS compact host, scene cards and TV",width);
 }
 const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce"}),page=await ctx.newPage();
 await page.clock.install();await page.goto(base+"/demo?mode=bingo");
 await page.getByRole("button",{name:/Start game/}).click();
 const reveal=page.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();await page.clock.fastForward(30000);await reveal.click();
 const dialog=page.locator("dialog.rank-ceremony[open]");await dialog.waitFor();
 const signal=dialog.locator(".cq-bingo-leader-frame .cq-bingo-signal"),controls=dialog.locator(".cq-bingo-leader-controls");
 await signal.waitFor();await controls.waitFor();
 const order=await dialog.evaluate(d=>{
  const s=d.querySelector(".cq-bingo-leader-frame .cq-bingo-signal"),c=d.querySelector(".cq-bingo-leader-controls"),f=d.querySelector(".cq-bingo-leader-layout"),p=f.querySelector(".cq-bingo-spotlight");
  return {signal:s.getBoundingClientRect().bottom,controls:c.getBoundingClientRect().top,frame:f.getBoundingClientRect().width,card:p?.getBoundingClientRect().width};
 });
 assert.ok(order.controls>=order.signal-1,"controls below BINGO");
 if(order.card)assert.ok(order.card/order.frame>=.27,"balanced desktop card");
 await ctx.close();console.log("PASS Bingo control order and desktop balance");
}finally{await browser.close()}
