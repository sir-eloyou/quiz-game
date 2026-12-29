import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir("tv-action-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const ticket="33333333-3333-4333-8333-333333333333";
try{
for(const [mode,kind] of [["Racing","race"],["Boss Battle","boss"],["Tug of War","tug"]]){
 for(const [width,height] of [[1440,900],[390,844],[768,1024],[844,390]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:width===768?"reduce":"no-preference"});
  await context.addInitScript(()=>{const original=Element.prototype.animate;window.tvMoves=[];Element.prototype.animate=function(k,o){if(this.matches(".match-board li"))window.tvMoves.push({duration:o.duration,keyframes:k});return original.call(this,k,o)}});
  let phase="open",requests=0, failure=false, revoked=false;
  const response=()=>({title:"Live game",mode,phase,round:2,total:3,left:1000,players:[{name:"Player 1",hero:"fox",score:phase==="open"?1000:1200},{name:"Player 2",hero:"cat",score:phase==="open"?500:1600}],action:kind==="race"?{kind,distance:3000,previous:[{name:"Player 1",score:1000},{name:"Player 2",score:500}]}:kind==="boss"?{kind,health:6,hits:phase==="open"?1:3,roundHits:phase==="open"?0:2}:{kind,sides:[{players:1,hits:phase==="open"?1:2,roundHits:phase==="open"?0:1,hero:"fox"},{players:1,hits:phase==="open"?0:1,roundHits:phase==="open"?0:1,hero:"cat"}] }});
  await context.route("**/rest/v1/rpc/**",async route=>{
   if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"*"}});
   assert(route.request().url().endsWith("/room_watch_action"));requests++;
   await route.fulfill({status:failure?503:200,contentType:"application/json",body:JSON.stringify(failure?{message:"fixture offline"}:revoked?null:response()),headers:{"access-control-allow-origin":"*"}});
  });
  const page=await context.newPage();
  await page.goto("http://127.0.0.1:3000/watch#room:"+ticket);
  await page.locator('[data-scene="'+kind+'"]').waitFor({timeout:30000});
  assert(await page.locator(".match-board").isVisible());
  phase="reveal";
  await page.getByText("Released round results",{exact:true}).waitFor();
  await page.waitForTimeout(1800);
  if(kind==="boss")assert(await page.getByText("3 HP left").isVisible());
  if(kind==="tug")assert(await page.getByText("Blaze leads",{exact:true}).isVisible());
  if(kind==="race")assert.equal(await page.locator('div[aria-label="Player 2 race lane"]').getAttribute("data-position"),"0.6297");
  assert((await page.locator(".match-board li").first().locator("strong").innerText()).includes("Player 2"));
  const moves=await page.evaluate(()=>window.tvMoves);
  if(width===768)assert.equal(moves.length,0);else assert(moves.some(m=>m.duration>=1000));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
  assert(requests>0);
  await page.screenshot({path:"tv-action-preview/"+kind+"-"+width+"x"+height+".png",fullPage:true});
  if(width===1440&&kind==="boss"){
   failure=true;await page.getByText("Connection interrupted · Reconnecting…").waitFor();assert.equal(await page.locator("[data-scene]").count(),0);
   failure=false;await page.locator("[data-scene=boss]").waitFor({timeout:15000});
   revoked=true;await page.getByText("This TV link is unavailable. Ask the person sharing for a new link.").waitFor();assert.equal(await page.locator("[data-scene]").count(),0);
  }
  await context.close();
 }
}
}finally{await browser.close()}
