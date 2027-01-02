import {showDemoTV} from "./entry-controls.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:["--no-sandbox"]});
const base=process.env.BINGO_BASE||"http://127.0.0.1:3579";
try{
 for(const width of [320,390,768,1280,1920]){
  const ctx=await browser.newContext({viewport:{width,height:width===768?1024:850},reducedMotion:"reduce"});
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
  const hostCard=host.locator("dialog.rank-ceremony[open] .cq-bingo-spotlight");
  await hostCard.waitFor();
  const selected=await hostCard.locator(".cq-spot-owner").getAttribute("data-hero");
  assert.ok(selected);
  for(const [surface,spot] of [["host",hostCard],["tv",card]]){
   assert.equal(await spot.locator(".cq-spot-owner").getAttribute("data-hero"),selected);
   const label=spot.locator(".cq-spot-name");
   const ownerName=(await label.textContent()).trim();
   assert.ok(ownerName && (await label.boundingBox()).width<=1);
   assert.ok((await spot.locator(".cq-spot-owner").ariaSnapshot()).includes(ownerName));
   assert.equal(await spot.locator(".cq-spot-name").innerText(),await hostCard.locator(".cq-spot-name").innerText());
   assert.equal(await spot.locator(".cq-spot-portrait svg").count(),1);
   assert.equal(await spot.locator(".bingo-card .bingo-grid > span").count(),25);
   assert.equal(await spot.locator(".bingo-letter").allTextContents().then(s=>s.join("")),"BINGO");
   assert.deepEqual(await spot.locator(".cq-spot-grid span").allTextContents(),await hostCard.locator(".cq-spot-grid span").allTextContents());
   if(process.env.PROOF_DIR)await spot.screenshot({path:process.env.PROOF_DIR+"/"+surface+"-"+width+".png"});
   assert(await spot.evaluate(el=>{
    const paper=el.querySelector(".bingo-card"),owner=el.querySelector(".cq-spot-owner");
    const center=n=>n.getBoundingClientRect().x+n.getBoundingClientRect().width/2;
    return Math.abs(center(paper)-center(owner.querySelector('.cq-spot-portrait')))<2 && getComputedStyle(paper).backgroundColor==="rgb(255, 247, 223)" && el.scrollWidth<=el.clientWidth+1;
   }),surface+" center, paper and bounds "+width);
  }
  const action=await tv.locator(".tv-bingo").boundingBox(),ranks=await tv.locator(".tv-leaderboard").boundingBox(),spot=await card.boundingBox();
  assert.ok(action&&ranks&&spot);
  assert.ok(spot.x>=action.x-1&&spot.x+spot.width<=action.x+action.width+1&&spot.y>=action.y-1&&spot.y+spot.height<=action.y+action.height+1,"TV card stays inside its panel");
  assert.ok(width<980?ranks.y>=action.y+action.height-1:ranks.x>=action.x+action.width-1,"TV card and leaderboard do not overlap");
  const overflow=await tv.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  assert.equal(overflow,false,"no horizontal TV overflow");
  assert.deepEqual(errors,[]);await ctx.close();console.log("PASS shared TV layout",width);
 }
}finally{await browser.close()}
