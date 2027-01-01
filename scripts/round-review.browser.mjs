import {chromium} from "playwright";
import fs from "node:fs/promises";import assert from "node:assert/strict";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
await fs.mkdir("round-review-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
// Invoke the real Skip action only while it is still Skip. Under software GPU
// load, a pointer action can land after the same button becomes Return.
async function skipIfMoving(dialog){
 await dialog.evaluate(el=>{if(el.dataset.stage!=="before"&&el.dataset.stage!=="moving")return;
  const button=el.querySelector("header button");
  if(!button||button.disabled||button.textContent.trim()!=="Skip animation")throw Error("Invalid Skip control");
  button.click();
 });
}

const board=[
 {id:"p2",name:"Sample Ada",score:1450,previous:500,answered:true,team:0,hits:2,look:{characterId:"fox",color:"red",item:"none"},streak:2,last:{value:["a"],points:950,ms:200,correct:true,streak:2}},
 {id:"p1",name:"Sample Ari",score:1300,previous:1000,answered:true,team:1,hits:1,look:{characterId:"panda",color:"blue",item:"none"},streak:1,last:{value:["a"],points:300,ms:100,correct:true,streak:1}},
 {id:"p3",name:"Sample Bea",score:800,previous:800,answered:true,team:0,hits:1,look:{characterId:"dino",color:"green",item:"none"},streak:0,last:{value:["b"],points:0,ms:300,correct:false,streak:0}},
 {id:"p4",name:"Sample Sol",score:300,previous:300,answered:false,team:1,hits:0,look:{characterId:"cat",color:"blue",item:"none"},streak:0}
];
const question={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000,note:"Mercury travels closest to the Sun."};
async function observeMotion(ctx){
 await ctx.addInitScript(()=>{
  window.__rankMotionEvents=[];
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){
   const animation=animate.call(this,frames,options);
   if(this.classList.contains("ceremony-row")){
    const keyframes=animation.effect?.getKeyframes?.()??[];
    const round=Number(this.closest(".rank-ceremony")?.querySelector("header small")?.textContent.match(/ROUND (\d+)/)?.[1]);
    const duration=animation.effect?.getTiming?.().duration;
    if(keyframes.length>=2&&keyframes[0].transform!==keyframes.at(-1).transform&&duration===3800)
     window.__rankMotionEvents.push({round,stage:this.closest(".rank-ceremony")?.dataset.stage,from:keyframes[0].transform,to:keyframes.at(-1).transform,duration,started:animation.playState!=="idle"});
   }
   return animation;
  };
 });
}
// Record the actual interpolated transform while the moving stage is visible.
async function observeTugMotion(ctx){
 await ctx.addInitScript(()=>{
  window.__tugPullEvents=[];
  const watch=()=>{
   const check=()=>{
    for(const hero of document.querySelectorAll(".rank-ceremony[data-stage=moving] .pull-side[data-tug-role=puller] > .race-hero")){
     const style=getComputedStyle(hero),m=style.transform==="none"?null:new DOMMatrixReadOnly(style.transform);
     if(!style.transitionProperty.includes("transform")||!m||Math.abs(m.m41)<0.5)continue;
     const round=Number(hero.closest(".rank-ceremony")?.querySelector("header small")?.textContent.match(/ROUND (\d+)/)?.[1]);
     if(round&&!window.__tugPullEvents.includes(round))window.__tugPullEvents.push(round);
    }
   };
   new MutationObserver(()=>{let frames=0;const sample=()=>{check();if(++frames<35&&document.querySelector(".rank-ceremony[data-stage=moving]"))requestAnimationFrame(sample)};requestAnimationFrame(sample)})
    .observe(document.documentElement,{subtree:true,attributes:true,childList:true,attributeFilter:["data-stage","data-tug-motion","data-tug-role"]});
  };
  if(document.documentElement)watch();else document.addEventListener("DOMContentLoaded",watch,{once:true});
 });
}
 async function tugMotionObserved(page,round){
  await page.waitForFunction(round=>window.__tugPullEvents.includes(round),round,{timeout:10000});
 }
 async function motionObserved(page,after=0){
 await page.waitForFunction(after=>window.__rankMotionEvents.slice(after).some(e=>e.started&&e.stage==="moving"),after);
 assert.ok(await page.evaluate(after=>window.__rankMotionEvents.slice(after).some(e=>e.started&&e.stage==="moving"&&e.duration===3800&&e.from!==e.to),after),"native browser FLIP animation with nonzero displacement");
 return page.evaluate(()=>window.__rankMotionEvents.length);
}
async function makeFixture(width,mode,automatic=false){
 const recording=width===1440&&!automatic;
 const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:recording?"no-preference":"reduce",...(recording?{recordVideo:{dir:"round-review-preview",size:{width,height:900}}}:{})});
 await observeTugMotion(ctx);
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
   if(width===1440&&mode!=="boss"){if(mode==="tug")await tugMotionObserved(page,1);else await page.locator(".rank-ceremony[data-stage=moving][open]").waitFor();await page.screenshot({path:`round-review-preview/${mode}-focus-motion-1440.png`});}
   await dialog.getByRole("button",{name:"Return to results",exact:true}).waitFor();
   assert.equal(await dialog.getByRole("button",{name:/Next question/}).count(),0);
   if(width===1440){await page.waitForTimeout(1000);await page.screenshot({path:`round-review-preview/${mode}-focus-1440.png`});}
   await dialog.getByRole("button",{name:"Return to results",exact:true}).click();await dialog.waitFor({state:"hidden"});
  }else {assert.equal(await dialog.count(),0,"Racing uses its actual circuit, not a rank overlay");await page.getByRole("button",{name:"Return to results",exact:true}).click();}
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
  if(mode!=="racing"&&width!==1440){const label=mode==="tug"?"Show Tug of War":mode==="boss"?"Show Boss Battle standings":"Show leaderboard focus";await page.getByRole("button",{name:label,exact:true}).click();await dialog.waitFor();await dialog.getByRole("button",{name:"Return to results",exact:true}).click();await dialog.waitFor({state:"hidden"});}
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


 // Six consecutive 30-seat synthetic rounds in every mode, all through the actual host UI.
 for(const mode of ["classic","racing","boss","tug"]){
  const c=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:"no-preference",recordVideo:{dir:"round-review-preview",size:{width:1280,height:900}}});
  await observeMotion(c);await observeTugMotion(c);await c.addInitScript(()=>{
   localStorage.setItem("quiz-cinematic-ranks","off");window.__finalFocusRounds=[];window.__finalFocusSnapshots={};
   const start=()=>new MutationObserver(()=>{const d=document.querySelector(".rank-ceremony[data-stage=final][open]");const n=Number(d?.querySelector("header small")?.textContent.match(/ROUND (\d+)/)?.[1]);if(n&&!window.__finalFocusRounds.includes(n)){window.__finalFocusRounds.push(n);window.__finalFocusSnapshots[n]={scores:[...d.querySelectorAll(".ceremony-score")].map(x=>Number(x.textContent.replaceAll(",",""))),names:[...d.querySelectorAll(".ceremony-name > b")].map(x=>x.textContent),next:[...d.querySelectorAll("button")].filter(b=>/Next question/.test(b.textContent)).length}}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["open","data-stage"]});
   if(document.documentElement)start();else document.addEventListener("DOMContentLoaded",start,{once:true});
  });
  let idx6=0,phase6="open",advances6=0,ticks6=0,reveals6=0;
  let score6=Array.from({length:30},(_,i)=>(29-i)*10),old6=score6.slice(),hits6=Array(30).fill(0);
  const looks=["fox","panda","cat","dino"];
  const players6=score6.map((score,i)=>({id:"sample-"+i,name:"Sample "+String(i+1).padStart(2,"0"),score,previous:score,answered:true,team:mode==="tug"?i%2:null,hits:0,look:{characterId:looks[i%4],color:i%2?"blue":"red",item:"none"},streak:0}));
  const rankNames=(values)=>players6.map((p,i)=>({name:p.name,score:values[i]})).sort((a,b)=>b.score-a.score).map(p=>p.name);
  await c.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    const {op,args}=req.postDataJSON();let data=true;
    if(op==="state")data={host:true,mine:null,phase:phase6,idx:idx6,title:"Six-round "+mode+" synthetic classroom",total:7,left:30000,q:question,board:players6.map((p,i)=>({...p,hits:hits6[i],score:score6[i],previous:old6[i],answered:true,last:phase6==="reveal"?{value:[score6[i]>old6[i]?"a":"b"],points:score6[i]-old6[i],ms:100,correct:score6[i]>old6[i],streak:score6[i]>old6[i]?1:0}:undefined})),paused:false,countdown:0,autoNext:idx6===5,autoDelay:5,autoReady:idx6===5&&phase6==="reveal",autoWait:0,gradedTotal:7,racing:mode==="racing",arena:mode==="boss"?"boss":mode==="tug"?"tug":null,teamCount:mode==="tug"?2:0,distance:7000};
    if(op==="advance"||op==="auto_tick"){
     assert.equal(args.phase,phase6);assert.equal(args.idx,idx6);
     if(phase6==="open"){assert.equal(op,"advance");old6=score6.slice();const w=score6.indexOf(Math.min(...score6));score6[w]+=1000;hits6[w]++;phase6="reveal";reveals6++;}
     else{assert.equal(phase6,"reveal");if(op==="auto_tick"){assert.equal(await hp.locator(".rank-ceremony[open],.race-focus-pending").count(),0,"no advance during focus");ticks6++;}else advances6++;phase6="open";idx6++;old6=score6.slice();}
    }
    await route.fulfill({status:200,json:data,headers});return;
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
  });
  const hp=await c.newPage();hp.setDefaultTimeout(18000);await hp.goto(base+"/room/1000001");
  const d6=hp.locator(".rank-ceremony[open]");let movingSeen=0;
  for(let i=0;i<6;i++){
   await hp.getByRole("button",{name:/Reveal answers/}).click();
   if(mode==="racing"){
    await hp.locator(".race-focus-pending .race-reveal-track").waitFor();
    assert.equal(await d6.count(),0);assert.equal(await hp.locator(".stage-tools .primary").isDisabled(),true);
    await hp.evaluate(()=>window.__raceReviewNode=document.querySelector(".race-reveal-track .circuit"));
    if(i<5)await hp.getByRole("button",{name:"Return to results",exact:true}).click();
    await hp.locator(".round-review .round-question").waitFor();
    assert.equal(await hp.evaluate(()=>window.__raceReviewNode===document.querySelector(".race-reveal-track .circuit")),true,"actual track survives layout transition without replay");
   }else if(mode==="boss"){
    await hp.waitForFunction(round=>window.__finalFocusRounds.includes(round),i+1);
    assert.deepEqual(await hp.evaluate(round=>window.__finalFocusSnapshots[round].names,i+1),rankNames(score6));
   }else{
    await hp.locator(".rank-ceremony[data-stage=before][open]").waitFor();
    if(mode==="classic")assert.deepEqual(await d6.locator(".ceremony-name > b").allTextContents(),rankNames(old6),"confirmed previous rank order round "+i);
    if(mode==="classic"){
     await hp.locator(".rank-ceremony[data-stage=moving][open]").waitFor();
     assert.deepEqual(await d6.locator(".ceremony-name > b").allTextContents(),rankNames(score6),"confirmed changed rank order round "+i);
     movingSeen=await motionObserved(hp,movingSeen);
    }else{
     await tugMotionObserved(hp,i+1);
    }
    if(i%2===0)await skipIfMoving(d6);
    await hp.waitForFunction(round=>window.__finalFocusRounds.includes(round),i+1);
   }
   if(mode!=="racing"){
    const snapshot=await hp.evaluate(round=>window.__finalFocusSnapshots[round],i+1);
    if(mode!=="tug")assert.deepEqual(snapshot.scores,score6.slice().sort((a,b)=>b-a));
    assert.equal(snapshot.next,0);
    if(i<5)await d6.getByRole("button",{name:"Return to results",exact:true}).click();
    // A late Skip click may coincide with the natural change to Return; observed
    // final state + confirmed review is sufficient, never a game transition.
    await d6.waitFor({state:"hidden"});await hp.locator(".round-review .round-question").waitFor();
    if(mode==="classic"&&(i===1||i===3)){await hp.getByRole("button",{name:"Show leaderboard focus",exact:true}).click();await hp.locator(".rank-ceremony[data-stage=moving][open]").waitFor();movingSeen=await motionObserved(hp,movingSeen);await skipIfMoving(d6);await d6.getByRole("button",{name:"Return to results",exact:true}).click();await d6.waitFor({state:"hidden"});}
   }
   const rankBoard=hp.locator(".round-review .rank-standings");
   await rankBoard.getByRole("button",{name:"Everyone",exact:true}).click();
   assert.deepEqual(await rankBoard.locator(".rank-points").evaluateAll(nodes=>nodes.map(n=>Number(n.firstChild.textContent.replaceAll(",","")))),score6.slice().sort((a,b)=>b-a));
   assert.equal(advances6,i);assert.equal(ticks6,0);
   if(i===0)await hp.screenshot({path:"round-review-preview/30-"+mode+"-review.png",fullPage:true});
   if(i<5)await hp.getByRole("button",{name:/Next question/}).click();
   else{await hp.waitForTimeout(2600);assert.equal(ticks6,0,"fresh final reading hold");}
   await hp.getByRole("button",{name:/Reveal answers/}).waitFor();
  }
  assert.deepEqual({advances6,ticks6,reveals6},{advances6:5,ticks6:1,reveals6:6});
  const v=hp.video();await c.close();if(v)await fs.rename(await v.path(),"round-review-preview/30-"+mode+"-six-rounds.webm");
  console.log("30 synthetic seats × 6 rounds "+mode+" passed (5 manual, 1 automatic)");
 }

 // Hosted solo is a genuine one-participant classroom podium, separate from
 // no-room practice. Verify the existing shared stadium, winner and trophy gap.
 for(const [width,height] of [[375,900],[622,420],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:width===1440?"no-preference":"reduce"});
  const solo={...board[0],id:"solo-winner",name:"Sample Solo",score:1234,previous:1234,team:null,hits:1};
  await ctx.route("**/*",async route=>{
   const req=route.request(),url=req.url();if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    const {op}=req.postDataJSON();assert.equal(op,"state","solo result proof never mutates room");
    await route.fulfill({status:200,json:{host:true,mine:null,phase:"finished",idx:0,total:1,title:"Synthetic hosted solo podium",left:0,q:question,board:[solo],paused:false,countdown:0,autoNext:false,autoDelay:8,autoReady:false},headers});return;
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
  });
  const page=await ctx.newPage();await page.goto(base+"/room/1000001");
  const d=page.locator(".podium-cinema[open]");await d.waitFor();
  await d.locator(".reveal-podium-seat[data-rank=\"1\"][data-visible=true]").waitFor();
  await page.locator(".podium-cinema[data-stage=complete][open]").waitFor();
  await d.locator(".direct-podium-character").waitFor();await page.waitForTimeout(300);
  assert.equal(await d.locator(".reveal-podium-seat[data-visible=true]").count(),1);
  assert.equal(await d.locator(".podium-player-name").innerText(),"Sample Solo");
  assert.equal(await d.locator(".direct-stage-banner p").innerText(),"1,234 points");
  assert.equal(await d.locator(".stadium-rank-spotlight[data-rank=\"1\"][data-revealed=true]").count(),1);
  assert.equal(await d.locator(".podium-placeholder").count(),0);
  const proof=await d.evaluate(el=>{const score=el.querySelector(".direct-stage-banner p").getBoundingClientRect(),trophy=el.querySelector(".podium-trophy").getBoundingClientRect();return {gap:trophy.top-score.bottom,trophyTop:trophy.top,trophyBottom:trophy.bottom,scoreTop:score.top,height:innerHeight}});
  console.log("Hosted solo stadium",width,height,JSON.stringify(proof));await page.screenshot({path:`round-review-preview/solo-host-${width}-podium.png`});
  assert.ok(proof.gap>=8,"winner score and overhead trophy need a visible gap");
  assert.ok(proof.scoreTop>=0&&proof.trophyBottom<=height+1,"winner score/trophy fully visible");
  await d.getByRole("button",{name:"Return to results",exact:true}).click();await d.waitFor({state:"hidden"});await ctx.close();
 }
}finally{await browser.close()}
