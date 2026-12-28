import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const width=Number(process.env.PODIUM_WIDTH||390),height=Number(process.env.PODIUM_HEIGHT||844);
const dir="grounded-podium-audit",base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const names=["Nephi winner","Panda second","Lehi third"],scores=[3000,2700,2400],characters=["scripture-nephi","panda","scripture-lehi"];
function board(count){return names.slice(0,count).map((name,i)=>({id:"fake-"+i,name,score:scores[i],previous:scores[i]-500,answered:true,look:{characterId:characters[i],color:"pink",item:"none",hair:"buns"},streak:1,last:{value:["a"],points:500,ms:200,correct:true,streak:1}}))}
function snapshot(el){
 const box=x=>{if(!x)return null;const r=x.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,width:r.width}};
 const seats=Array.from(el.querySelectorAll(".reveal-podium-seat")).map(x=>({rank:Number(x.dataset.rank),shown:x.dataset.visible==="true",pedestal:box(x.querySelector(".podium-pedestal")),hero:box(x.querySelector(".direct-podium-character")),space:box(x.querySelector(".podium-hero-space")),label:box(x.querySelector(".podium-player-name")),name:x.querySelector(".podium-player-name")?.textContent||"",score:x.querySelector(".podium-pedestal")?.textContent||""}));
 return {floor:el.getBoundingClientRect().bottom,viewportHeight:innerHeight,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,seats,banner:box(el.querySelector(".direct-stage-banner")),score:box(el.querySelector(".direct-stage-banner p")),trophy:box(el.querySelector(".podium-trophy")),heading:box(el.querySelector(".direct-stage-banner h2")),button:box(el.querySelector(".podium-header-actions button")),buttons:Array.from(el.querySelectorAll(".podium-header-actions button")).map(box),status:box(el.querySelector(".podium-audio-controls span"))};
}
function validateGrounded(m,tag){
 assert.ok(Math.abs(m.floor-height)<=1,tag+" modal viewport "+JSON.stringify(m));
 assert.ok(m.seats.every(x=>Math.abs(x.pedestal.bottom-m.floor)<=1.5),tag+" floor seam "+JSON.stringify(m));
 assert.ok(m.scrollHeight<=m.clientHeight+2,tag+" vertical overflow "+JSON.stringify(m));
 assert.ok(m.scrollWidth<=m.clientWidth+2,tag+" horizontal overflow "+JSON.stringify(m));
}
function validatedFinal(m,count,tag){
 validateGrounded(m,tag);
 assert.equal(m.seats.filter(x=>x.shown).length,count);
 const ranks=m.seats.slice().sort((a,b)=>a.rank-b.rank);
 assert.ok(ranks.every((s,i)=>s.name===names[i]&&s.score.includes(scores[i].toLocaleString("en-US"))),tag+" authoritative winners");
 for(let i=1;i<ranks.length;i++)assert.ok(ranks[i-1].pedestal.height>ranks[i].pedestal.height,tag+" proper ranked heights");
 for(const s of ranks){
  assert.ok(s.hero.top>=0&&s.hero.bottom<=s.label.top+2&&s.hero.left>=s.pedestal.left-2&&s.hero.right<=s.pedestal.right+2,tag+" hero within seat "+JSON.stringify(s));
  assert.ok(s.label.bottom<=s.pedestal.top+2,tag+" label no overlap");
 }
 if(count>1)assert.ok(ranks[1].hero.height>=ranks[0].hero.height*.96,tag+" normalized second hero");
 assert.ok(m.score.bottom+2<=m.trophy.top,tag+" score and trophy clear "+JSON.stringify(m));
 assert.ok(m.heading.bottom<=m.score.top+2,tag+" title score clear");
 assert.ok(m.button.top>=0&&m.button.bottom<=height+1,tag+" Return visible");
 assert.ok(m.buttons.every(b=>b.left>=0&&b.right<=width+1&&b.top>=0&&b.bottom<=height+1),tag+" all sound buttons visible");
 if(m.status?.height>0)assert.ok(m.buttons.every(b=>b.right<=m.status.left+1||b.left>=m.status.right-1||b.bottom<=m.status.top+1||b.top>=m.status.bottom-1),tag+" audio status unobstructed "+JSON.stringify(m));
}
async function run(mode,count,reduced,record){
 const tag=mode+"-"+width+"x"+height+"-"+count+(reduced?"-reduced":"");
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:reduced?"reduce":"no-preference",...(record?{recordVideo:{dir:dir+"/videos",size:{width,height}}}:{})});
 await ctx.addInitScript(()=>{localStorage.setItem("quiz-sound","off");localStorage.setItem("quiz-music","off");window.__riseFrames=[];let start=performance.now();function observe(now){const d=document.querySelector(".podium-cinema[open]");if(d){for(const s of d.querySelectorAll('.reveal-podium-seat[data-visible=true]')){const step=s.querySelector(".podium-pedestal").getBoundingClientRect(),space=s.querySelector(".podium-hero-space").getBoundingClientRect();window.__riseFrames.push({t:now-start,rank:Number(s.dataset.rank),h:step.height,top:step.top,bottom:step.bottom,space:space.bottom,floor:d.getBoundingClientRect().bottom})}}if(window.__riseFrames.length<10000)requestAnimationFrame(observe)}requestAnimationFrame(observe)});
 await ctx.route("**/*",async route=>{const req=route.request(),url=req.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return}
   const {op}=req.postDataJSON();
   const q={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic."};
   const s={host:true,mine:null,phase:"finished",idx:4,title:"Synthetic grounded podium "+mode,total:5,left:0,q,board:board(count),paused:false,countdown:0,...(mode==="racing"?{racing:true}:mode==="boss"||mode==="tug"?{arena:mode}:{})};
   await route.fulfill({status:200,json:op==="state"?s:true,headers});return
  }
  if(url.startsWith(base)||/^(data:|blob:)/.test(url))await route.continue();else await route.abort()
 });
 const p=await ctx.newPage();p.setDefaultTimeout(40000);
 await p.goto(base+"/room/1000001");
 const d=p.locator(".podium-cinema[open].grounded-podium-cinema");await d.waitFor();
 if(!reduced){
  for(let rank=count;rank>=1;rank--){
   await d.locator('.reveal-podium-seat[data-rank="'+rank+'"][data-visible=true]').waitFor();
   // Frame capture during the actual animation; do not force timing or states.
   await p.waitForTimeout(220);
   await p.screenshot({path:dir+"/"+tag+"-rise-rank-"+rank+".png"});
   await p.waitForTimeout(850);
  }
 }
 await p.locator('.podium-cinema[open][data-stage="complete"]').waitFor();
 await p.waitForTimeout(1000);
 const final=await d.evaluate(snapshot);validatedFinal(final,count,tag);
 assert.equal(await d.locator(".stadium-rank-spotlight[data-revealed=true]").count(),count);
 if(reduced)assert.equal(await d.locator(".podium-pedestal").evaluateAll(x=>x.some(e=>e.getAnimations().length)),false,tag+" static reduced motion");
 else{
  const frames=await p.evaluate(()=>window.__riseFrames);
  for(let rank=1;rank<=count;rank++){
   const trace=frames.filter(f=>f.rank===rank),first=trace[0],last=trace.at(-1);
   assert.ok(trace.length>=10,tag+" frames sampled "+rank);
   assert.ok(first.h<last.h*.6&&last.h-first.h>=25,tag+" true vertical growth rank "+rank+" "+JSON.stringify({first,last}));
   assert.ok(trace.every(f=>Math.abs(f.bottom-f.floor)<=1.5),tag+" pedestal stayed grounded in motion");
   assert.ok(Math.abs((last.h-first.h)+(last.space-first.space))<=3,tag+" hero space tracks moving step "+JSON.stringify({first,last}));
   assert.ok(trace.every(f=>Math.abs((f.top-f.space)-(first.top-first.space))<=3),tag+" no separating hero from step");
  }
  await fs.writeFile(dir+"/"+tag+"-motion.json",JSON.stringify(frames));
 }
 // True current main's final visual style: only remove the new opt-in CSS class;
 // no geometry, data or markup is mocked. Restore for exact final comparison.
 await p.screenshot({path:dir+"/"+tag+"-after.png"});
 await d.evaluate(el=>el.classList.remove("grounded-podium-cinema"));
 await p.waitForTimeout(1000); // Allow old hero animation to settle for faithful baseline screenshot.
 const old=await p.locator(".podium-cinema[open]").evaluate(snapshot);
 await p.screenshot({path:dir+"/"+tag+"-before.png"});
 if(width===390&&height===844)assert.ok(old.seats.every(s=>old.floor-s.pedestal.bottom>60),tag+" reproduced mobile blank floor gap");
 await p.locator(".podium-cinema[open]").evaluate(el=>el.classList.add("grounded-podium-cinema"));
 await p.waitForTimeout(1100);
 const newD=p.locator(".podium-cinema[open]");await newD.getByRole("button",{name:"Return to results"}).click();await newD.waitFor({state:"hidden"});
 assert.equal(await p.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]").count(),count);
 await fs.writeFile(dir+"/"+tag+"-geometry.json",JSON.stringify({old,final},null,2));
 console.log("GROUNDED",tag,JSON.stringify({beforeGap:old.floor-old.seats[0].pedestal.bottom,afterGap:final.floor-final.seats[0].pedestal.bottom,scroll:[final.scrollHeight,final.clientHeight],heights:final.seats.map(s=>s.pedestal.height)}));
 const video=p.video();await ctx.close();if(video)await video.saveAs(dir+"/"+tag+"-silent.webm");
}
try{
 for(const mode of ["classic","racing","boss","tug"])await run(mode,3,false,mode==="classic"||width===390);
 for(const count of [1,2])await run("classic",count,false,width===390);
 await run("classic",3,true,false);
}finally{await browser.close()}
