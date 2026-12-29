import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir("tv-final-review",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const ticket="77777777-7777-4777-8777-777777777777";
const modes=["Classic","Racing","Tug of War","Teams","Survival","Remix","Quest","Boss Battle"];
const ordinary=[{name:"Player 1",hero:"fox",score:1800},{name:"Player 2",hero:"cat",score:1400},{name:"Player 3",hero:"panda",score:900}];
try{
 for(const [mode,viewport,reduced,tie] of [...modes.map(mode=>[mode,{width:1280,height:720},false,false]),["Racing",{width:390,height:844},false,true],["Tug of War",{width:844,height:390},false,false],["Classic",{width:768,height:1024},true,true],["Classic",{width:1366,height:768},false,true],["Classic",{width:390,height:844},true,false]]){
  const width=viewport.width,safe=mode.toLowerCase().replaceAll(" ","-"),zero=mode==="Classic"&&width===390&&reduced;
  const record=width===1280?{recordVideo:{dir:"tv-final-review/videos/"+safe,size:viewport}}:{};
  const context=await browser.newContext({viewport,reducedMotion:reduced?"reduce":"no-preference",...record});
  await context.addInitScript(()=>{window.finalTimes=[];window.finalAudio=0;let active=null;const original=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.finalAudio++;return original.apply(this,args)};new MutationObserver(()=>{const el=document.querySelector(".tv-mode-finale");if(el&&!active){active={start:performance.now(),end:null,stages:[],ranks:[],openingHeading:null,championHeading:null,firstRankLabel:null,trophy:false};window.finalTimes.push(active)}else if(!el&&active){active.end=performance.now();active=null}if(el&&active){const stage=el.getAttribute("data-stage");if(!active.stages.includes(stage))active.stages.push(stage);if(stage==="opening")active.openingHeading=el.querySelector(".tv-finale-opening h2")?.textContent;if(stage==="champion"){active.championHeading=el.querySelector(".tv-finale-podium h2")?.textContent;active.firstRankLabel=el.querySelector('.tv-finale-seat[data-rank="1"] .tv-finale-pedestal>span')?.textContent;active.trophy=!!el.querySelector(".tv-finale-trophy")}for(const seat of el.querySelectorAll(".tv-finale-seat[data-shown=true]")){const rank=Number(seat.getAttribute("data-rank"));if(!active.ranks.includes(rank))active.ranks.push(rank)}}}).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:["data-stage","data-shown"]})});
  let phase="open",failure=false;
  const players=zero?ordinary.map(p=>({...p,score:0})):tie?ordinary.map((p,i)=>({...p,score:i<2?1800:900})):ordinary;
  const action=mode==="Racing"?{kind:"race",distance:3000,previous:players.map(p=>({name:p.name,score:p.score/2}))}:mode==="Tug of War"?{kind:"tug",sides:[{players:1,hits:4,roundHits:0,hero:"fox"},{players:2,hits:4,roundHits:0,hero:"cat"}]}:mode==="Boss Battle"?{kind:"boss",health:8,hits:5,roundHits:0}:undefined;
  const feed=()=>({title:"Live game",mode,phase,round:4,total:4,left:10000,prompt:phase==="finished"?null:"What can we learn by helping each other?",options:["PRIVATE_ANSWER"],key:"PRIVATE_KEY",players,action});
  await context.route("**/rest/v1/rpc/**",route=>route.fulfill({status:route.request().method()==="OPTIONS"?204:failure?503:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"*"},body:route.request().method()==="OPTIONS"?"":JSON.stringify(failure?{message:"fixture reconnect"}:feed())}));
  const page=await context.newPage();await page.goto("http://127.0.0.1:3000/watch#room:"+ticket);
  await page.locator(".match-board").waitFor({timeout:30000});
  const finale=page.getByRole("region",{name:"Final scores ceremony"});
  assert.equal(await finale.count(),0);assert.equal(await page.evaluate(()=>window.finalAudio),0);
  if(mode==="Classic"&&width===1280)await page.getByRole("button",{name:"Finale sound off"}).click();
  phase="reveal";await page.getByText("ROUND REVEALED").waitFor();assert.equal(await finale.count(),0);
  phase="finished";
  if(mode==="Boss Battle"){await page.getByRole("status",{name:"Titan survived result"}).waitFor();assert.equal(await finale.count(),0);await page.getByRole("status",{name:"Titan survived result"}).waitFor({state:"hidden",timeout:8500})}
  await finale.waitFor({timeout:15000});
  const box=await finale.boundingBox();assert(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=viewport.height+1,JSON.stringify(box));assert(!(await page.locator("body").innerText()).includes("PRIVATE_"));
  const start=await page.evaluate(()=>window.finalTimes[0]?.start??performance.now()),until=async(ms)=>{await page.waitForTimeout(Math.max(0,ms-((await page.evaluate(()=>performance.now()))-start)))};
  if(!reduced){
   await until(550);
   await page.screenshot({path:"tv-final-review/"+safe+"-"+width+"-opening.png"});
   await until(1500);await page.screenshot({path:"tv-final-review/"+safe+"-"+width+"-podium.png"});
   await until(3350);
  }
  await page.screenshot({path:"tv-final-review/"+safe+"-"+width+"-final.png"});
  await finale.waitFor({state:"hidden",timeout:9000});
  const measured=await page.evaluate(()=>window.finalTimes[0]);assert(measured.end-measured.start>=4900&&measured.end-measured.start<=6500,JSON.stringify(measured));
  if(!reduced&&mode==='Racing')assert.equal(measured.openingHeading,'FINISH LINE!');
  if(!reduced&&mode==='Tug of War')assert.equal(measured.openingHeading,'BLAZE WINS!');
  if(zero){assert.equal(measured.championHeading,"Game complete");assert.equal(measured.trophy,false)}else if(tie){assert.equal(measured.championHeading,"Joint highest score");assert.equal(measured.firstRankLabel,"#1 · Tied");assert.equal(measured.trophy,true)}else{assert.equal(measured.championHeading,"Player 1 wins!");assert.equal(measured.trophy,true)}
  const expected=zero?[]:tie?[3,1]:[3,2,1];if(reduced)assert.deepEqual([...measured.ranks].sort(),[...expected].sort());else assert.deepEqual(measured.ranks,expected);
  assert(await page.locator(".match-board").isVisible());assert.equal(await page.locator("dialog[open]").count(),0);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.equal(await page.evaluate(()=>window.finalAudio),mode==="Classic"&&width===1280?3:0);
  await page.screenshot({path:"tv-final-review/"+safe+"-"+width+"-standings.png",fullPage:true});
  if(mode==="Classic"&&width===1366){failure=true;await page.getByText("Connection interrupted · Reconnecting…").waitFor({timeout:18000});failure=false;await page.locator(".match-board").waitFor({timeout:15000});assert.equal(await finale.count(),0)}
  await context.close();
 }
}finally{await browser.close()}
