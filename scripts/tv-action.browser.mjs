import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir("tv-action-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const ticket="33333333-3333-4333-8333-333333333333";
try{
for(const [mode,kind] of [["Racing","race"],["Boss Battle","boss"],["Tug of War","tug"]]){
 for(const [width,height] of [[1280,720],[1440,810],[1920,1080],[390,844],[768,1024],[844,390]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:width===768?"reduce":"no-preference",...(width===1440&&kind==="race"?{recordVideo:{dir:"tv-action-preview",size:{width:1440,height:810}}}:{})});
  await context.addInitScript(()=>{const original=Element.prototype.animate;window.tvMoves=[];Element.prototype.animate=function(k,o){if(this.matches(".match-board li"))window.tvMoves.push({duration:o.duration,keyframes:k});return original.call(this,k,o)}});
  let phase="open",requests=0, failure=false, revoked=false, showPrompt=true;
  const prompt=width===844?"How can a team work together to solve a difficult challenge, encourage each member to participate, and use what they learned in the previous round to make a thoughtful decision in the next one?":"What can we learn from working together to solve a challenge?";
  const response=()=>({title:"Live game",mode,phase,round:2,total:3,left:18000,prompt:showPrompt?prompt:null,options:["PRIVATE_ANSWER"],key:"PRIVATE_KEY",players:[{name:"Player 1",hero:"fox",score:phase==="open"?1000:1200},{name:"Player 2",hero:"cat",score:phase==="open"?500:1600},...(width>=1000&&kind==="race"?[{name:"Player 3",hero:"panda",score:400},{name:"Player 4",hero:"dino",score:300}]:[])],action:kind==="race"?{kind,distance:3000,previous:[{name:"Player 1",score:1000},{name:"Player 2",score:500}]}:kind==="boss"?{kind,health:6,hits:phase==="open"?1:3,roundHits:phase==="open"?0:2}:{kind,sides:[{players:1,hits:phase==="open"?1:2,roundHits:phase==="open"?0:1,hero:"fox"},{players:1,hits:phase==="open"?0:1,roundHits:phase==="open"?0:1,hero:"cat"}] }});
  await context.route("**/rest/v1/rpc/**",async route=>{
   if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"*"}});
   assert(route.request().url().endsWith("/room_watch_action"));requests++;
   await route.fulfill({status:failure?503:200,contentType:"application/json",body:JSON.stringify(failure?{message:"fixture offline"}:revoked?null:response()),headers:{"access-control-allow-origin":"*"}});
  });
  const page=await context.newPage();
  await page.goto("http://127.0.0.1:3000/watch#room:"+ticket);
  await page.locator('[data-scene="'+kind+'"]').waitFor({timeout:30000});
  assert(await page.locator(".match-board").isVisible());
  const questionCard=page.getByRole("region",{name:"Current question"});
  await page.waitForFunction(()=>Array.from(document.querySelectorAll(".tv-action .race-hero,.tv-leaderboard .race-hero")).every(el=>el.querySelector("canvas[data-ready]")||[...el.querySelectorAll("svg")].some(svg=>getComputedStyle(svg).visibility!=="hidden"&&svg.getBoundingClientRect().width>0)));
  await page.waitForTimeout(450);
  async function geometry(){
   const problems=await page.evaluate(()=>{const errs=[];const inside=(a,b,epsilon=3)=>a.top>=b.top-epsilon&&a.left>=b.left-epsilon&&a.bottom<=b.bottom+epsilon&&a.right<=b.right+epsilon;
    for(const lane of document.querySelectorAll(".tv-racing-lane .road")){const hero=lane.querySelector(".race-hero");if(!hero||!inside(hero.getBoundingClientRect(),lane.getBoundingClientRect()))errs.push("runner outside lane");}
    for(const hero of document.querySelectorAll(".tv-action .race-hero,.tv-leaderboard .race-hero")){const surface=hero.querySelector("canvas[data-ready]")||hero.querySelector("svg");if(!surface||!inside(surface.getBoundingClientRect(),hero.getBoundingClientRect(),7))errs.push("portrait surface outside hero");}
    for(const side of document.querySelectorAll(".tv-tug .pull-side")){const hero=side.querySelector(".race-hero"),label=side.querySelector("b"),count=side.querySelector("span");if(hero.getBoundingClientRect().bottom>label.getBoundingClientRect().top+2||label.getBoundingClientRect().bottom>count.getBoundingClientRect().top+2)errs.push("team label overlap");}
    return errs;});assert.deepEqual(problems,[]);
   const dims=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,iw:innerWidth,ih:innerHeight}));
   assert(dims.w<=dims.iw+2,JSON.stringify(dims));if(width>=1000)assert(dims.h<=dims.ih+2,mode+" "+phase+" "+JSON.stringify(dims));
  }
  assert(await questionCard.isVisible());
  assert.equal(await questionCard.locator(".tv-question-index>span").count(),0);
  assert.equal(await questionCard.locator(".tv-question-text").innerText(),prompt);
  assert(await questionCard.getByText("Question 2 of 3").isVisible());
  assert(await questionCard.getByText("Time left · 18s").isVisible());
  assert(!(await page.locator("body").innerText()).includes("PRIVATE_"));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
  await geometry();
  await page.screenshot({path:"tv-action-preview/"+kind+"-"+width+"x"+height+"-active.png",fullPage:true});
  phase="reveal";
  await page.getByText("Released round results",{exact:true}).waitFor();
  await page.waitForTimeout(1800);
  assert(await questionCard.getByText("ROUND REVEALED").isVisible());
  assert.equal(await questionCard.locator(".tv-question-text").innerText(),prompt);
  assert(!(await page.locator("body").innerText()).includes("PRIVATE_"));
  if(kind==="boss")assert(await page.getByText("3 HP left").isVisible());
  if(kind==="tug")assert(await page.getByText("Blaze leads",{exact:true}).isVisible());
  if(kind==="race")assert.equal(await page.locator('div[aria-label="Player 2 race lane"]').getAttribute("data-position"),"0.6297");
  assert((await page.locator(".match-board li").first().locator("strong").innerText()).includes("Player 2"));
  const moves=await page.evaluate(()=>window.tvMoves);
  if(width===768)assert.equal(moves.length,0);else assert(moves.some(m=>m.duration>=1000));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
  assert(requests>0);
  await geometry();
  await page.screenshot({path:"tv-action-preview/"+kind+"-"+width+"x"+height+"-reveal.png",fullPage:true});
  if(width===1440&&kind==="boss"){
   showPrompt=false;await questionCard.waitFor({state:"hidden"});assert(await page.locator("[data-scene=boss]").isVisible());
   failure=true;await page.getByText("Connection interrupted · Reconnecting…").waitFor();assert.equal(await page.locator("[data-scene]").count(),0);
   failure=false;await page.locator("[data-scene=boss]").waitFor({timeout:15000});
   revoked=true;await page.getByText("This TV link is unavailable. Ask the person sharing for a new link.").waitFor();assert.equal(await page.locator("[data-scene]").count(),0);
  }
  await context.close();
 }
}
 // Classic uses exactly the same question card, with standings only.
 const classic=await browser.newContext({viewport:{width:1280,height:720}});
 await classic.route("**/rest/v1/rpc/**",route=>route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify({title:"Live game",mode:"Classic",phase:"open",round:1,total:5,left:25000,prompt:"Which example shows kindness?",players:[{name:"Player 1",hero:"fox",score:0}]})}));
 const cp=await classic.newPage();
 await cp.goto("http://127.0.0.1:3000/watch#room:"+ticket);
 await cp.getByRole("region",{name:"Current question"}).waitFor({timeout:30000});
 assert(await cp.getByText("Which example shows kindness?").isVisible());
 assert(await cp.locator(".match-board").isVisible());
 assert.equal(await cp.locator("[data-scene]").count(),0);
 await cp.screenshot({path:"tv-action-preview/classic-1280x720-active.png",fullPage:true});
 await classic.close();
}finally{await browser.close()}
