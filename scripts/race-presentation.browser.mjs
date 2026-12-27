// Run against the local Next dev server with synthetic Supabase URL/key.
// NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic-test-only npm run dev
// node scripts/race-presentation.browser.mjs
import {chromium} from "playwright";
import assert from "node:assert/strict";
const base=process.env.BASE_URL||"http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const browser=await chromium.launch({args:["--no-sandbox"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const q={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000,note:"Mercury is closest."};
try{
 for(const [width,auto] of [[390,false],[1280,true]]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference"});
  let phase="open",idx=0,ticks=0,manual=0;
  await ctx.addInitScript(()=>{
   let freeze=true;
   window.__raceStages=[];
   new MutationObserver(()=>{
    if(freeze&&document.querySelector(".race-focus-pending .race-reveal-track")){
     freeze=false;
     // Deterministic main-thread stall before initial track paint; old
     // 1900ms deadline expired during this exact reproduction.
     const end=performance.now()+2300;while(performance.now()<end){}
    }
    const moving=document.querySelector(".race-camera-stage")?.getAttribute("data-moving");
    const pending=!!document.querySelector(".race-focus-pending"),review=!!document.querySelector(".round-review-banner"),key=[pending,review,moving].join(":");
    if(key!==window.__raceStages.at(-1)?.key)window.__raceStages.push({key,pending,review,moving,t:performance.now()});
   }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["class","data-moving"]});
  });
  await ctx.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    const {op,args}=req.postDataJSON();let data=true;
    if(op==="state")data={host:true,mine:null,phase,idx,title:"Synthetic race regression",total:5,left:30000,q,board:[0,1,2].map(i=>({id:"p"+i,name:"Sample "+i,score:idx*500+(phase==="reveal"?1000-i*100:0),previous:idx*500,answered:true,team:null,hits:idx+(phase==="reveal"?1:0),look:{characterId:["fox","panda","dino"][i],color:"blue",item:"none"},streak:1,last:{value:["a"],points:1000-i*100,ms:200,correct:true,streak:1}})),paused:false,countdown:0,autoNext:auto,autoDelay:5,autoReady:auto&&phase==="reveal"&&idx===0,autoWait:0,racing:true,arena:null,teamCount:0,gradedTotal:5,distance:5000};
    if(op==="advance"){assert.equal(args.idx,idx);assert.equal(args.phase,phase);if(phase==="open")phase="reveal";else{phase="open";idx++;manual++;}}
    if(op==="auto_tick"){assert.equal(args.idx,idx);assert.equal(phase,"reveal");phase="open";idx++;ticks++;}
    await route.fulfill({status:200,json:data,headers});return;
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(30000);
  await page.goto(base+"/room/1000001");await page.getByRole("button",{name:/Reveal answers/}).click();
  await page.locator(".race-focus-pending .race-camera-stage[data-moving=true]").waitFor();
  assert(await page.locator(".stage-tools .primary").isDisabled());
  await page.locator(".round-review-banner").waitFor();
  const stages=await page.evaluate(()=>window.__raceStages);
  const running=stages.find(e=>e.pending&&e.moving==="true");
  const settled=stages.find(e=>e.pending&&e.moving==="false"&&e.t>running.t);
  const reviewed=stages.find(e=>e.review&&e.t>settled.t);
  assert(settled.t-running.t>=1600&&reviewed.t-settled.t>=1200,"painted race plus settled hold");
  assert.equal(idx,0);assert.equal(ticks,0);assert.equal(manual,0);
  if(auto){await page.waitForTimeout(1600);assert.equal(ticks,0);await page.getByRole("button",{name:/Reveal answers/}).waitFor();assert.equal(ticks,1);}
  else{
   await page.getByRole("button",{name:"Replay race",exact:true}).click();
   await page.locator(".race-focus-pending").waitFor();
   await page.getByRole("button",{name:"Return to results now",exact:true}).click();
   await page.locator(".round-review-banner").waitFor();assert.equal(manual,0);
   await page.getByRole("button",{name:/Next question/}).click();await page.getByRole("button",{name:/Reveal answers/}).waitFor();assert.equal(manual,1);
  }
  await page.getByRole("button",{name:/Reveal answers/}).click();await page.locator(".race-focus-pending").waitFor();await page.locator(".round-review-banner").waitFor();
  assert.equal(idx,1);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await ctx.close();console.log("Synthetic hosted racing, repeated lap, "+width+"px, "+(auto?"Auto Next":"manual replay/skip")+" passed.");
 }
}finally{await browser.close()}
