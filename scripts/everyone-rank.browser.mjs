import {clickHostSecondary} from "./host-control-helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",kind=process.env.RANK_CASE||"390";
const baseline=kind==="before",reduced=kind==="reduced",fallback=kind==="fallback";
const width=baseline||reduced||fallback?390:Number(kind),height=width===689?541:900;
await fs.mkdir("everyone-rank-evidence",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const local=r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort();
async function context(recording=false){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:reduced?"reduce":"no-preference",...(recording?{recordVideo:{dir:"everyone-rank-evidence",size:{width,height}}}:{})});
 await ctx.addInitScript(({fallback})=>{
   window.rankPerf={webglAttempts:0,webglContexts:0,canvases:[]};const seen=new WeakSet(),get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    if(/^webgl|experimental-webgl/.test(type)){
     window.rankPerf.webglAttempts++;
     if(fallback)return null;
     const out=get.call(this,type,...args);if(out&&!seen.has(out)){seen.add(out);window.rankPerf.webglContexts++;window.rankPerf.canvases.push(this);}return out;
    }
    return get.call(this,type,...args);
   };
 },{fallback});
 return ctx;
}
async function choose(board,label,count){
 await board.getByRole("button",{name:label,exact:true}).click();
 await board.locator(".rank-row").nth(count-1).waitFor({state:"attached"});
 assert.equal(await board.locator(".rank-row").count(),count);
 assert.equal(await board.getByRole("button",{name:label,exact:true}).getAttribute("aria-pressed"),"true");
}
async function pixels(canvas){
 return canvas.evaluate(el=>{const c=el.getContext("2d"),a=c.getImageData(0,0,el.width,el.height).data;let hash=2166136261,alpha=0;
  for(let i=0;i<a.length;i++){hash=Math.imul(hash^a[i],16777619);if(i%4===3&&a[i]>24)alpha++;}
  return {hash:hash>>>0,alpha,clip:el.dataset.clip};});
}
async function probe(page,board,tag,index=0,{waitMotion=true}={}){
 const row=board.locator(".rank-row").nth(index);await row.scrollIntoViewIfNeeded();
 const hero=row.locator(".race-hero");assert.equal(await hero.count(),1,"same animated hero model in every rank");
 const canvas=hero.locator("canvas");await canvas.waitFor();
 if(fallback){
  await hero.locator("svg").waitFor();assert.equal(await canvas.getAttribute("data-ready"),null);
  await hero.click();assert.notEqual(await hero.getAttribute("data-reaction"),"Idle","fallback retains hero interaction");
  await page.screenshot({path:`everyone-rank-evidence/${tag}-fallback.png`});return {fallback:true};
 }
 await hero.locator("canvas[data-ready=true]").waitFor({timeout:30000});
 const before=await pixels(canvas);assert.ok(before.alpha>100,"painted 3D canvas is not blank");
 if(waitMotion){await page.waitForTimeout(750);let after=await pixels(canvas);
  if(!reduced)for(let i=0;i<8&&after.hash===before.hash;i++){await page.waitForTimeout(500);after=await pixels(canvas);}
  if(reduced){assert.equal(after.hash,before.hash,"reduced-motion frame is stable");assert.equal(after.clip,"Idle");}
  else assert.notEqual(after.hash,before.hash,"actual painted hero changes between frames");
  await page.screenshot({path:`everyone-rank-evidence/${tag}.png`});
  return {before,after};
 }
 return before;
}
async function readyBudget(page,board,tag){
 await page.waitForTimeout(450);
 const metrics=await board.evaluate(el=>{
  const clip=el.querySelector(".ceremony-scroll")?.getBoundingClientRect()??el.getBoundingClientRect();
  let visible=0,ready=0,readyOutside=0,rows=0;
  for(const r of el.querySelectorAll(".rank-row")){
   rows++;const h=r.querySelector(".race-hero"),b=h?.getBoundingClientRect();
   if(!b)continue;
   const inView=b.bottom>Math.max(0,clip.top)&&b.top<Math.min(innerHeight,clip.bottom)&&b.right>0&&b.left<innerWidth;
   if(inView)visible++;
   if(h.querySelector("canvas[data-ready=true]")){ready++;if(!inView)readyOutside++;}
  }
  return {rows,visible,ready,readyOutside,webgl:window.rankPerf.webglContexts,atlas:window.rankPerf.canvases.filter(c=>!c.isConnected&&c.width===512&&c.height===512).length,contexts:window.rankPerf.canvases.map(c=>({w:c.width,h:c.height,attached:c.isConnected})),attempts:window.rankPerf.webglAttempts,overflow:document.documentElement.scrollWidth>innerWidth+1};
 });
 assert.equal(metrics.overflow,false);
 if(!fallback){
  assert.ok(metrics.ready>0&&metrics.ready<=metrics.visible+1,"only visible compact heroes registered");
  assert.ok(metrics.readyOutside<=1,"offscreen heroes released from atlas");
  assert.equal(metrics.atlas,1,"exactly one offscreen 512×512 leaderboard atlas");
  assert.ok(metrics.webgl<=(width===320?3:1),"no additional per-rank WebGL contexts; the guest own-hero view may use its existing renderer/probe");
 }else {assert.equal(metrics.webgl,0);assert.ok(metrics.attempts<=3,"cached unsupported renderer avoids retry per row");}
 console.log("RANK PERF",kind,tag,JSON.stringify(metrics));
 return metrics;
}
try{
 // Actual existing public demo entry point: 30 fictional players, no external endpoints.
 if(baseline||(!reduced&&!fallback&&width===390)){
  const c=await context(),p=await c.newPage();p.setDefaultTimeout(30000);await c.route("**/*",local);
  await p.goto(base+"/demo?mode=classic");await clickHostSecondary(p,"Automatic round focus on");await p.getByRole("button",{name:/Start game/}).click();
  await p.getByRole("button",{name:/Reveal answers/}).waitFor();await p.getByText(/30\s*\/\s*30 answered/).waitFor();await p.getByRole("button",{name:/Reveal answers/}).click();
  const board=p.locator(".round-review .rank-standings");await board.waitFor();
  await choose(board,"Top 5",5);await probe(p,board,baseline?"before-top-5":"demo-top-5");
  await choose(board,"Everyone",30);await board.locator(".rank-row").first().scrollIntoViewIfNeeded();
  if(baseline){
   assert.equal(await board.locator(".race-hero").count(),0,"reproduces forced static 2D compact row");
   await p.screenshot({path:"everyone-rank-evidence/before-everyone.png"});
  }else {await probe(p,board,"demo-everyone");await readyBudget(p,board,"demo-everyone");}
  await c.close();
 }
 if(!baseline){
  // Real host/guest route, mocked in-browser authoritative responses only.
  // Two rounds of 100 independent fictional seats, exact score order supplied by fixture.
  const recording=width===689&&!reduced&&!fallback;
  const c=await context(recording);let phase="reveal",idx=0,advances=0;
  const guest=width===320,teams=width===689;
  if(guest)await c.addInitScript(()=>sessionStorage.setItem("seat:1000001","synthetic-only-seat"));
  if(reduced||fallback||guest)await c.addInitScript(()=>localStorage.setItem("quiz-round-focus","off"));
  const names=Array.from({length:100},(_,i)=>"Fictional "+String(i+1).padStart(3,"0"));
  const prev=Array.from({length:100},(_,i)=>(100-i)*9),scores=prev.map((v,i)=>v+(i*137)%1000);
  const q={kind:"Multiple choice",text:"Synthetic planets",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic."};
  const looks=["fox","panda","cat","dino","scripture-nephi","ot-deborah"];
  const state=()=>({host:!guest,mine:guest?"p99":null,phase,idx,title:"Synthetic 100-seat leaderboard",total:3,left:30000,q,paused:false,countdown:0,autoNext:false,autoReady:false,teamCount:teams?2:0,board:names.map((name,i)=>({id:"p"+i,name,score:scores[i],previous:prev[i],answered:true,team:teams?i%2:null,hits:1,look:{characterId:i===99?"retired-hero-id":looks[i%looks.length],color:i%2?"red":"blue",item:"none"},streak:3,last:{value:["a"],points:scores[i]-prev[i],ms:300,correct:true,streak:3}}))});
  const expected=()=>scores.slice().sort((a,b)=>b-a);
  await c.route("**/*",async r=>{
    const req=r.request(),url=req.url();
    if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
      const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
      if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
      const {op,args}=req.postDataJSON();let data=true;
      if(op==="state")data=state();
      else if(op==="advance"){
       assert.equal(guest,false);assert.equal(args.idx,idx);assert.equal(args.phase,phase);advances++;
       if(phase==="reveal"){idx++;phase="open";for(let i=0;i<100;i++)prev[i]=scores[i];}
       else {phase="reveal";for(let i=0;i<100;i++)scores[i]+=(99-i)*11;}
      }else throw Error("Unexpected RPC "+op);
      return r.fulfill({status:200,json:data,headers});
    }return local(r);
  });
  const p=await c.newPage();p.setDefaultTimeout(30000);const errs=[];p.on("pageerror",e=>errs.push(e.message));
  await p.goto(base+"/room/1000001"+(guest?"?student=1":""));
  const dialog=p.locator(".rank-ceremony[open]");
  if(!guest&&!fallback&&!reduced){
   await dialog.waitFor();await dialog.getByRole("button",{name:"Return to results",exact:true}).waitFor();
   assert.equal(await dialog.locator(".rank-row").count(),100);
   const focus=dialog.getByRole("region",{name:"Leaderboard",exact:true});
   assert.deepEqual((await focus.locator(".ceremony-score").allTextContents()).map(x=>Number(x.replaceAll(",",""))),expected());
   await probe(p,focus,"host-"+width+"-everyone-focus");await readyBudget(p,focus,"focus-top");
   await probe(p,focus,"host-"+width+"-everyone-bottom",99);await readyBudget(p,focus,"focus-bottom");
   assert.equal(await focus.locator(".rank-row").first().locator("canvas[data-ready=true]").count(),0,"offscreen first hero released");
   await choose(focus,"Top 5",5);await probe(p,focus,"host-"+width+"-focus-top5",0,{waitMotion:false});
   await choose(focus,"Top 10",10);await probe(p,focus,"host-"+width+"-focus-top10",0,{waitMotion:false});
   await choose(focus,"Everyone",100);
   await dialog.getByRole("button",{name:"Return to results",exact:true}).click();await dialog.waitFor({state:"hidden"});
  }
  const board=p.locator(".rank-standings").last();await board.waitFor();
  await choose(board,"Top 5",5);await probe(p,board,"host-"+kind+"-top5");
  await choose(board,"Top 10",10);await probe(p,board,"host-"+kind+"-top10",0,{waitMotion:false});
  await choose(board,"Everyone",100);
  await p.waitForTimeout(1100);
  assert.equal(await board.locator(".rank-row").filter({hasText:"Fictional 100"}).locator(".race-hero").getAttribute("aria-label"),"Random move with Fox","stale saved hero falls back safely");
  assert.deepEqual(await board.locator(".rank-points").evaluateAll(nodes=>nodes.map(n=>Number(n.firstChild.textContent.replaceAll(",","")))),expected());
  await probe(p,board,"host-"+kind+"-everyone");await readyBudget(p,board,"normal-top");
  await probe(p,board,"host-"+kind+"-last",99);await readyBudget(p,board,"normal-last");
  if(!fallback)assert.equal(await board.locator(".rank-row").first().locator("canvas[data-ready=true]").count(),0);
  if(guest){assert.equal(await board.locator(".rank-row.own").count(),1,"guest keeps own row");}
  if(!guest&&!reduced&&!fallback){
   await p.getByRole("button",{name:/Next question/}).click();await p.getByRole("button",{name:/Reveal answers/}).click();
   await dialog.waitFor();await dialog.getByRole("button",{name:"Return to results",exact:true}).waitFor();
   assert.equal(await dialog.locator(".rank-row").count(),100);
   assert.deepEqual((await dialog.locator(".ceremony-score").allTextContents()).map(x=>Number(x.replaceAll(",",""))),expected(),"changed second-round ranks exact");
   assert.ok(await dialog.locator(".rank-row[data-rise=true]").count()>0);
   await probe(p,dialog.getByRole("region",{name:"Leaderboard",exact:true}),"host-"+width+"-round2");
   await dialog.getByRole("button",{name:"Return to results",exact:true}).click();await dialog.waitFor({state:"hidden"});assert.equal(advances,2);
  }
  assert.deepEqual(errs,[]);
  const video=p.video();await c.close();if(video)await fs.rename(await video.path(),"everyone-rank-evidence/everyone-3d-live-689.webm");
  console.log("PASS synthetic 100-seat",kind,guest?"guest":teams?"team host":"classic host");
 }
}finally{await browser.close();}
