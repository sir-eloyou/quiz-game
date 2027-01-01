import {solveWordDemo} from "./scripture-demo-helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const mode=process.env.DEMO_AUTO_MODE||"classic";
const style=["quick","show","learn"].includes(mode);
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000",delay=mode==="racing"?8:mode==="boss"?12:5;
const width=mode==="tug"?390:mode==="boss"?689:1440,height=width===689?541:900;
await fs.mkdir("demo-auto-evidence",{recursive:true});
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox",...(process.env.QUIZ_NO_GL?["--disable-webgl"]:[]),"--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 const ctx=await browser.newContext({viewport:{width,height},recordVideo:process.env.QUIZ_SKIP_VIDEO?undefined:{dir:"demo-auto-evidence",size:{width,height}}});
 const blocked=[],errors=[];
 await ctx.route("**/*",r=>{const q=r.request(),url=q.url();if((url.startsWith(base+"/")&&["GET","HEAD","OPTIONS"].includes(q.method()))||/^(data:|blob:)/.test(url))return r.continue();blocked.push(q.method());return r.abort();});
 await ctx.addInitScript(()=>{
  window.__demoAuto=[];
  let prior="";
  const watch=()=>new MutationObserver(()=>{
   const intro=document.querySelector(".show-intro"),banner=document.querySelector(".round-review-banner"),dialog=document.querySelector(".rank-ceremony[open],.show-recap[open],.podium-cinema[open]");
   const primary=document.querySelector(".stage-tools .primary"),text=primary?.textContent||"";
   const race=document.querySelector(".race-focus-pending .race-camera-stage");
   const round=Number(banner?.querySelector("small")?.textContent.match(/ROUND (\d+)/)?.[1]||0);
   const review=!!banner&&!dialog&&!primary?.disabled;
   const open=/Reveal answers/.test(text);
   const stage=dialog?.getAttribute("data-stage")||dialog?.className||"";
   const moving=race?.getAttribute("data-moving")||"";
   const key=[round,review,open,stage,moving,!!race,!!intro].join(":");
   if(key!==prior){prior=key;window.__demoAuto.push({round,review,open,stage,moving,race:!!race,intro:!!intro,t:performance.now()});}
  }).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["data-stage","open","disabled","class","data-moving","data-playback-state"]});
  if(document.documentElement)watch();else document.addEventListener("DOMContentLoaded",watch,{once:true});
 });
 const page=await ctx.newPage();page.setDefaultTimeout(45000);page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"/demo?mode="+(style?"classic&presentation="+mode:mode));
 const trigger=page.getByRole("button",{name:/Auto Next Questions ·/});
 const panel=page.getByRole("region",{name:"Auto Next Questions settings"});
 async function enable(){await trigger.click();await panel.getByRole("button",{name:/Enable auto next/}).click();await panel.getByRole("combobox").selectOption(String(delay));await panel.getByRole("button",{name:"Close Auto Next settings"}).click();}
 async function disable(){await trigger.click();await panel.getByRole("button",{name:/Switch to manual/}).click();await panel.getByRole("button",{name:"Close Auto Next settings"}).click();}
 await trigger.waitFor();assert.match(await trigger.getAttribute("aria-label"),/Manual/);
 await enable();assert.match(await trigger.getAttribute("aria-label"),new RegExp(delay+" seconds"));
 await page.screenshot({path:"demo-auto-evidence/"+mode+"-enabled.png"});
 await page.waitForTimeout(1200);assert.equal(await page.getByRole("button",{name:/Start game/}).count(),1,"never auto-start lobby");
 await page.getByRole("button",{name:/Start game/}).click();
 const reveal=page.getByRole("button",{name:/Reveal answers/});
 await reveal.waitFor();
 if(mode==="classic"){
  await page.getByRole("button",{name:"Pause",exact:true}).click();
  await page.getByRole("button",{name:"Resume",exact:true}).waitFor();
  await page.waitForTimeout(2000);assert.equal(await reveal.count(),1,"paused question cannot advance");
  await page.getByRole("button",{name:"Resume",exact:true}).click();
 }
 const review=page.locator(".round-review-banner");
 async function visibleReview(i){
  await page.waitForFunction(i=>window.__demoAuto.some(e=>e.round===i&&e.review),i,{timeout:60000});
  await review.waitFor();await page.locator(".stage-tools .primary:not(:disabled)").waitFor();
  assert.match(await review.innerText(),new RegExp("ROUND "+i+" · REVIEW RESULTS"));
  // A newly committed racing review briefly waits for the post-render gate.
  // Require its real countdown before validating the full measured hold.
  await review.getByText(/Auto Next in/).waitFor({timeout:5000});
  assert.match(await review.innerText(),/Auto Next in/);
 }
 const rounds=style?1:5;
 for(let i=1;i<=rounds;i++){
  await visibleReview(i);
  if(i===1){await page.screenshot({path:"demo-auto-evidence/"+mode+"-results-hold.png"});console.log("VISIBLE REVIEW",mode,i,delay);}
  if(mode==="classic"&&i===2){
   await disable();assert.match(await review.innerText(),/Manual/);
   await page.waitForTimeout(6500);assert.match(await review.innerText(),/ROUND 2/,"cancel prevents advancement after previous timer expires");
   await trigger.click();
   // Measure from the actual switch event. Closing the settings panel can take
   // multiple animation frames and is not when the reading interval starts.
   const toggle=panel.getByRole("button",{name:/Enable auto next/});
   await toggle.evaluate(el=>el.addEventListener("click",()=>{window.__resumeAt=performance.now()},{capture:true,once:true}));
   await toggle.click();
   const resumeAt=await page.evaluate(()=>window.__resumeAt);
   await panel.getByRole("button",{name:"Close Auto Next settings"}).click();
   await reveal.waitFor();assert.ok(await page.evaluate(t=>performance.now()-t,resumeAt)>=delay*1000-350,"fresh hold after re-enabling");
  }else if(i===5){
   await page.locator(".podium-cinema[open]").waitFor({timeout:45000});
   await page.locator(".podium-cinema[data-stage=complete][open]").waitFor();
   assert.equal(await page.locator(".reveal-podium-seat[data-visible=true]").count(),3);
   await page.screenshot({path:"demo-auto-evidence/"+mode+"-podium.png"});
  }else{
   await reveal.waitFor({timeout:45000});
   const events=await page.evaluate(()=>window.__demoAuto),shown=events.find(e=>e.round===i&&e.review);
   const next=events.find(e=>e.open&&e.t>shown.t);
   assert.ok(next&&next.t-shown.t>=delay*1000-350,"full result hold before the next question");
   if(mode==="racing"){const moving=events.filter(e=>e.race&&e.moving==="true"&&e.t<shown.t).at(-1);const settled=events.find(e=>moving&&e.race&&e.moving==="false"&&e.t>moving.t);assert.ok(moving&&settled&&settled.t-moving.t>=1600&&shown.t-settled.t>=1200,"actual visible racing movement and settled hold before results");}
  }
  console.log("PASS",mode,"round",i,"full "+delay+"s reading hold; no duplicate advance");
 }
 if(mode==="classic"){
  // Phase 6/7 compatibility: the public demo hub, local Word Search and
  // sample learner progress must still work without a real account or writes.
  await page.goto(base+"/demos");
  await page.locator('a[href="/demo/word-search"]').first().click();
  await page.getByRole("heading",{name:"Word Search",exact:true}).waitFor();
  await solveWordDemo(page,false);
  await solveWordDemo(page,true);
  await page.screenshot({path:"demo-auto-evidence/phase7-word-search.png"});
  await page.goto(base+"/student?demo=1");
  await page.getByRole("navigation",{name:"Class rewards"}).getByRole("button",{name:"My Progress",pressed:true}).waitFor();await page.getByRole("button",{name:"Exit demo"}).waitFor();
  await page.getByText("Demo · Sample results only",{exact:true}).waitFor();
  await page.screenshot({path:"demo-auto-evidence/phase6-progress.png"});
  console.log("PASS Phase 6/7 sample progress and actual Word Search solve");
 }
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[],"public demo tests never call a classroom or external service");
 await fs.writeFile("demo-auto-evidence/"+mode+"-timeline.json",JSON.stringify(await page.evaluate(()=>window.__demoAuto),null,2));
 const video=page.video();await ctx.close();if(video)await fs.rename(await video.path(),"demo-auto-evidence/"+mode+"-automatic.webm");
}finally{await browser.close()}
