import {chromium} from "playwright";
import fs from "node:fs/promises";import assert from "node:assert/strict";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
await fs.mkdir("round-review-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const board=[
 {id:"p2",name:"Sample Ada",score:1450,previous:500,answered:true,team:0,hits:2,look:{characterId:"fox",color:"red",item:"none"},streak:2,last:{value:["a"],points:950,ms:200,correct:true,streak:2}},
 {id:"p1",name:"Sample Ari",score:1300,previous:1000,answered:true,team:1,hits:1,look:{characterId:"panda",color:"blue",item:"none"},streak:1,last:{value:["a"],points:300,ms:100,correct:true,streak:1}},
 {id:"p3",name:"Sample Bea",score:800,previous:800,answered:true,team:0,hits:1,look:{characterId:"dino",color:"green",item:"none"},streak:0,last:{value:["b"],points:0,ms:300,correct:false,streak:0}},
 {id:"p4",name:"Sample Sol",score:300,previous:300,answered:false,team:1,hits:0,look:{characterId:"cat",color:"blue",item:"none"},streak:0}
];
const question={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000,note:"Mercury travels closest to the Sun."};
async function makeFixture(width,mode,automatic=false){
 const recording=width===1440&&!automatic;
 const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:recording?"no-preference":"reduce",...(recording?{recordVideo:{dir:"round-review-preview",size:{width,height:900}}}:{})});
 let phase="reveal",idx=0,ticks=0,manual=0;const team=mode==="tug"?2:0;const modeBoard=board.map(p=>({...p,team:team?p.team:null}));
 await ctx.route("**/*",async route=>{
  const req=route.request(),url=req.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
   const {op,args}=req.postDataJSON();let data=true;
   if(op==="state")data={host:true,mine:null,phase,idx,title:"Synthetic "+mode+" round review",total:2,left:30000,q:question,board:modeBoard,paused:false,countdown:0,autoNext:automatic,autoDelay:5,autoReady:automatic&&idx===0,autoWait:phase==="reveal"?0:null,racing:mode==="racing",arena:mode==="boss"?"boss":mode==="tug"?"tug":null,teamCount:team,gradedTotal:2,distance:2000};
   if(op==="auto_tick"||op==="advance"){assert.equal(args.idx,0);assert.equal(args.phase,"reveal");assert.equal(phase,"reveal");if(op==="auto_tick")ticks++;else manual++;phase="open";idx=1;}
   await route.fulfill({status:200,json:data,headers});return;
  }if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
 });
 return {ctx,page:await ctx.newPage(),counts:()=>({ticks,manual})};
}
try{
 for(const width of [375,768,1440]) for(const mode of ["classic","racing","boss","tug"]){
  const {ctx,page,counts}=await makeFixture(width,mode);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/room/1000001");
  const dialog=page.locator(".rank-ceremony[open]");
  if(mode!=="racing"){
   await dialog.waitFor();
   if(width===1440&&mode!=="boss"){await page.locator(".rank-ceremony[data-stage=moving][open]").waitFor();await page.screenshot({path:`round-review-preview/${mode}-focus-motion-1440.png`});}
   await dialog.getByRole("button",{name:"Return to results",exact:true}).waitFor();
   assert.equal(await dialog.getByRole("button",{name:/Next question/}).count(),0);
   if(width===1440){await page.waitForTimeout(1000);await page.screenshot({path:`round-review-preview/${mode}-focus-1440.png`});}
   await dialog.getByRole("button",{name:"Return to results",exact:true}).click();await dialog.waitFor({state:"hidden"});
  }else assert.equal(await dialog.count(),0,"Racing uses its actual circuit, not a rank overlay");
  await page.locator(".round-review .round-question").waitFor();
  await page.getByRole("heading",{name:"Leaderboard",exact:true}).waitFor();
  const fit=await page.evaluate(()=>{const q=document.querySelector(".round-question").getBoundingClientRect(),r=document.querySelector(".rank-standings").getBoundingClientRect();return {horizontal:document.documentElement.scrollWidth<=innerWidth+1,stacked:r.top>=q.bottom-1,centered:Math.abs(r.left-q.left)<2&&Math.abs(r.width-q.width)<2}});
  assert.deepEqual(fit,{horizontal:true,stacked:true,centered:true});
  assert.deepEqual(await page.locator(".rank-standings .rank-points").evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent)),["1,450","1,300","800","300"]);
  if(mode==="racing")await page.getByRole("region",{name:"Race track"}).waitFor();
  if(mode==="boss")await page.getByRole("region",{name:"Boss Battle"}).waitFor();
  if(mode==="tug")await page.getByRole("region",{name:"Tug of War"}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:`round-review-preview/${mode}-${width}.png`,fullPage:true});
  if(width===1440){await page.locator(".round-question").scrollIntoViewIfNeeded();await page.waitForTimeout(1500);await page.locator(".rank-standings").scrollIntoViewIfNeeded();await page.waitForTimeout(1800);if(mode==="boss"||mode==="tug"){await page.locator(".arena-pane").scrollIntoViewIfNeeded();await page.waitForTimeout(1000);}}
  if(mode!=="racing"&&width!==1440){const label=mode==="tug"?"Show Tug of War":mode==="boss"?"Show Boss Battle standings":"Show cinematic leaderboard";await page.getByRole("button",{name:label,exact:true}).click();await dialog.waitFor();await dialog.getByRole("button",{name:"Return to results",exact:true}).click();await dialog.waitFor({state:"hidden"});}
  assert.deepEqual(counts(),{ticks:0,manual:0});await page.getByRole("button",{name:/Next question/}).click();await page.getByRole("button",{name:/Reveal answers/}).waitFor();assert.deepEqual(counts(),{ticks:0,manual:1});
  assert.deepEqual(errors,[]);
  if(width===1440)await page.waitForTimeout(900);
  const video=page.video();await ctx.close();if(video){const path=await video.path();await fs.rename(path,`round-review-preview/${mode}-round-review.webm`);}
  console.log("Round review "+mode+" "+width+" passed");
 }
 const {ctx,page,counts}=await makeFixture(1440,"classic",true);await page.goto(base+"/room/1000001");
 const dialog=page.locator(".rank-ceremony[open]");await dialog.waitFor();await dialog.waitFor({state:"hidden"});
 await page.locator(".round-review .round-question").waitFor();
 await page.waitForTimeout(3000);assert.deepEqual(counts(),{ticks:0,manual:0},"server ready cannot skip the fresh review hold");
 await page.screenshot({path:"round-review-preview/auto-hold-1440.png",fullPage:true});
 await page.getByRole("button",{name:/Reveal answers/}).waitFor();assert.deepEqual(counts(),{ticks:1,manual:0},"only one auto next after review hold");await ctx.close();
 console.log("Auto Next post-ceremony reading hold passed");
}finally{await browser.close()}
