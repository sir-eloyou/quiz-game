import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir("tv-action-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const ticket="44444444-4444-4444-8444-444444444444";
try{
for(const reducedMotion of ["no-preference","reduce"]){
 const context=await browser.newContext({viewport:{width:1440,height:810},reducedMotion,...(reducedMotion==="no-preference"?{recordVideo:{dir:"tv-action-preview",size:{width:1440,height:810}}}:{})});
 await context.addInitScript(()=>{window.tvAudioStarts=0;const orig=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.tvAudioStarts++;return orig.apply(this,args)}});
 let phase="open", hits=1, round=1, roundHits=0, failure=false;
 const response=()=>({title:"Live game",mode:"Boss Battle",phase,round,total:4,left:18000,prompt:"What can we learn by helping each other?",options:["PRIVATE_ANSWER"],key:"PRIVATE_KEY",players:[{name:"Player 1",hero:"fox",score:hits*500},{name:"Player 2",hero:"cat",score:hits*400}],action:{kind:"boss",health:6,hits,roundHits}});
 await context.route("**/rest/v1/rpc/**",async route=>{
  if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"*"}});
  await route.fulfill({status:failure?503:200,contentType:"application/json",body:JSON.stringify(failure?{message:"fixture reconnect"}:response()),headers:{"access-control-allow-origin":"*"}});
 });
 const page=await context.newPage();
 await page.goto("http://127.0.0.1:3000/watch#room:"+ticket);
 const monster=page.locator(".tv-monster"),celebration=page.getByRole("status",{name:"Titan defeated celebration"});
 await monster.waitFor({timeout:30000});
 const status=()=>page.evaluate(()=>window.tvAudioStarts);
 assert.equal(await status(),0);
 // First confirmed hit is silent while spectator sound is off.
 phase="reveal";hits=2;roundHits=1;
 await page.locator('.tv-monster[data-impact=true]').waitFor();
 assert.equal(await status(),0);
 assert.equal(await celebration.count(),0);
 assert(await page.getByText("4 HP left").isVisible());
 if(reducedMotion==="reduce")assert.equal(await page.locator(".tv-monster .crystal").evaluate(el=>getComputedStyle(el).animationName),"none");
 await page.locator('.tv-monster[data-impact=false]').waitFor();
 // User gesture enables effects; repeated same feed never replays.
 await page.getByRole("button",{name:"Effects off"}).click();
 assert(await page.getByRole("button",{name:"Effects on"}).getAttribute("aria-pressed")==="true");
 phase="open";round=2;roundHits=0;
 await page.getByText("Question 2 of 4").waitFor();
 phase="reveal";hits=3;roundHits=1;
 await page.locator('.tv-monster[data-impact=true]').waitFor();
 await page.waitForFunction(()=>window.tvAudioStarts===1);
 await page.screenshot({path:"tv-action-preview/boss-confirmed-impact-"+reducedMotion+".png",fullPage:true});
 await page.waitForTimeout(1200);assert.equal(await status(),1);
 assert.equal(await celebration.count(),0);
 // Defeat only on the actual terminal HP transition.
 phase="open";round=3;roundHits=0;
 await page.getByText("Question 3 of 4").waitFor();
 phase="reveal";hits=6;roundHits=3;
 await celebration.waitFor();
 const started=Date.now();
 assert.equal(await celebration.getAttribute("data-duration"),"5000");
 if(reducedMotion==="reduce")assert.equal(await page.locator(".tv-boss-final-monster").evaluate(el=>getComputedStyle(el).animationName),"none");
 else assert.equal(await page.locator(".tv-boss-final-monster").evaluate(el=>getComputedStyle(el).animationDuration),"5s");
 await page.waitForFunction(()=>window.tvAudioStarts===2);
 await page.waitForTimeout(2300);
 await page.screenshot({path:"tv-action-preview/boss-defeat-"+reducedMotion+".png",fullPage:true});
 // Host can already advance; card updates while the effect ends independently.
 phase="open";round=4;roundHits=0;
 await page.getByText("Question 4 of 4").waitFor();
 await celebration.waitFor({state:"hidden",timeout:8000});
 assert(Date.now()-started>=4500);
 assert(await page.getByText("Titan defeated!").isVisible());
 assert(await page.locator(".match-board").isVisible());
 assert.equal(await status(),2);
 assert(!(await page.locator("body").innerText()).includes("PRIVATE_"));
 failure=true;await page.getByText("Connection interrupted · Reconnecting…").waitFor();
 failure=false;await monster.waitFor({timeout:15000});
 assert.equal(await celebration.count(),0);assert.equal(await status(),2);
 assert(await page.getByRole("button",{name:"Effects off"}).isVisible());
 await context.close();
}
}finally{await browser.close()}
