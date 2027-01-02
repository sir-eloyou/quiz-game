import {showDemoTV} from "./entry-controls.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:["--no-sandbox"]});
const base=process.env.BINGO_BASE||"http://127.0.0.1:3579";
try{
 for(const width of [390,1280,1920]){
  const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:"reduce"});
  const host=await ctx.newPage();const errors=[];ctx.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
  await host.clock.install();
  await host.goto(base+"/demo?mode=bingo");
  await showDemoTV(host);
  const [tv]=await Promise.all([ctx.waitForEvent("page"),host.getByRole("button",{name:"Open demo TV"}).click()]);
  await tv.locator(".tv-bingo").waitFor({timeout:30000});
  await host.getByRole("button",{name:/Start game/}).click();
  const reveal=host.getByRole("button",{name:/Reveal answers/});await reveal.waitFor({timeout:20000});
  await host.clock.fastForward(30000);await reveal.click();
  const card=tv.locator(".tv-bingo .cq-bingo-spotlight").filter({has:tv.locator(".cq-spot-grid")});
  await card.waitFor({timeout:25000});
  const action=await tv.locator(".tv-bingo").boundingBox(),ranks=await tv.locator(".tv-leaderboard").boundingBox(),spot=await card.boundingBox();
  assert.ok(action&&ranks&&spot);
  assert.ok(spot.x>=action.x-1&&spot.x+spot.width<=action.x+action.width+1&&spot.y>=action.y-1&&spot.y+spot.height<=action.y+action.height+1,"TV card stays inside its panel");
  assert.ok(width<980?ranks.y>=action.y+action.height-1:ranks.x>=action.x+action.width-1,"TV card and leaderboard do not overlap");
  const overflow=await tv.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  assert.equal(overflow,false,"no horizontal TV overflow");
  assert.deepEqual(errors,[]);await ctx.close();console.log("PASS shared TV layout",width);
 }
}finally{await browser.close()}
