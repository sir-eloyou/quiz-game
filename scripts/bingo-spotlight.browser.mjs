import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const base=process.env.BINGO_BASE||"http://127.0.0.1:3579";
try{
 for(const width of [390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:"reduce"});
  const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  for(const route of ["/demo","/demo/student"]){
   await page.goto(base+route+"?mode=classic");
   const group=page.getByRole("group",{name:"Demo play style"});
   await group.getByRole("button",{name:"Bingo",exact:true}).click();
   await page.waitForURL("**/*mode=bingo*");
   assert.equal(await group.getByRole("button",{name:"Bingo",exact:true}).getAttribute("aria-pressed"),"true");
  }
  await page.goto(base+"/demo?mode=bingo");
  await page.getByRole("button",{name:/Start game/}).click();
  const reveal=page.getByRole("button",{name:/Reveal answers/});
  await reveal.waitFor({timeout:20000});await reveal.click();
  const spot=page.getByRole("complementary",{name:"Bingo card spotlight"}).filter({has:page.locator(".cq-spot-grid")}).first();
  await spot.waitFor({timeout:20000});
  assert.ok(await spot.locator(".cq-spot-name").innerText());
  assert.equal(await spot.locator(".cq-spot-grid span").count(),25);
  assert.deepEqual(errors,[]);
  await ctx.close();console.log("PASS demo style and first-reveal named spotlight",width);
 }
}finally{await browser.close()}
