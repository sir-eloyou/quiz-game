import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("podium-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}),base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const cases=[
 ["classic",689,541,false,"reported"],
 ["racing",689,541,false,"race"],
 ["boss",689,541,false,"boss"],
 ["tug",689,541,false,"tug"],
 ["classic",320,900,false,"phone"],
 ["classic",622,420,false,"landscape"],
 ["classic",1440,900,false,"desktop"],
 ["classic",689,541,true,"reduced"]
];
const fakeBoard=(mode,shape)=>((shape==="desktop"||shape==="phone")?[["p1","Nephi",3000,"scripture-nephi","blue"],["p2","Panda",2700,"panda","pink"],["p3","Lehi",2400,"scripture-lehi","red"]]:[["p1","Val",3000,"scripture-lehi","blue"],["p2","Gio",2700,"frog","green"],["p3","Lila",2400,"mouse","blue"]]).map(([id,name,score,characterId,color],i)=>({id,name,score,previous:score-500,answered:true,team:mode==="tug"?i%2:null,hits:2,look:{characterId,color,item:"none"},streak:1,last:{value:["a"],points:500,ms:200,correct:true,streak:1}}));
function readPixels(seat){
 const c=seat.querySelector(".direct-podium-character canvas");if(!c)return null;
 const scratch=document.createElement("canvas");scratch.width=scratch.height=128;
 const ctx=scratch.getContext("2d",{willReadFrequently:true});ctx.drawImage(c,0,0,128,128);
 const data=ctx.getImageData(0,0,128,128).data;
 let x0=128,x1=-1,y0=128,y1=-1,drawn=0;
 for(let y=0;y<128;y++)for(let x=0;x<128;x++)if(data[(y*128+x)*4+3]>30){drawn++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 if(drawn<100)return null;
 const r=c.getBoundingClientRect(),step=seat.querySelector(".podium-pedestal").getBoundingClientRect();
 return {ratio:(y1-y0+1)/128,paintedHeight:(y1-y0+1)*r.height/128,canvasHeight:r.height,feetGap:step.top-(r.top+(y1+1)*r.height/128),left:x0/128,right:x1/128,top:y0/128,bottom:y1/128,painted:drawn};
}
const verify=(v,tag)=>{
 assert(v,tag+" painted canvas");
 assert(v.ratio>=.73&&v.ratio<=.98,tag+" actual painted silhouette fills stable frame: "+JSON.stringify(v));
 assert(v.left>=.005&&v.right<=.995&&v.top>=.005,tag+" no cropped pixels "+JSON.stringify(v));
 assert(v.feetGap>=-2&&v.feetGap<=v.canvasHeight*.08+4,tag+" feet close to step "+JSON.stringify(v));
};
try{
 for(const [mode,width,height,reduced,shape] of cases){
  const recording=width===689&&!reduced,ctx=await browser.newContext({viewport:{width,height},reducedMotion:reduced?"reduce":"no-preference",...(recording?{recordVideo:{dir:"podium-audit",size:{width,height}}}:{})});
  // Test-only instrumentation: preserve actual WebGL frames so alpha pixel
  // measurements reflect the displayed animation, not cached fit geometry.
  await ctx.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,attrs,...rest){return original.call(this,kind,(kind==="webgl"||kind==="webgl2"||kind==="experimental-webgl")?{...attrs,preserveDrawingBuffer:true}:attrs,...rest)}});
  const board=fakeBoard(mode,shape);
  await ctx.route("**/*",async route=>{const req=route.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    const {op}=req.postDataJSON();assert.equal(op,"state","isolated finished room read only");
    const q={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer."};
    const data={host:true,mine:null,phase:"finished",idx:4,title:"Synthetic "+mode+" podium fit",total:5,left:0,q,board,paused:false,countdown:0,racing:mode==="racing",arena:mode==="boss"?"boss":mode==="tug"?"tug":null,teamCount:mode==="tug"?2:0,gradedTotal:5};
    await route.fulfill({status:200,json:data,headers});return;
   }if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(45000);const errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(base+"/room/1000001");
  const d=p.locator(".podium-cinema[open]");await d.waitFor();
  const during={};
  for(const rank of [3,2,1]){
   const seat=d.locator('.reveal-podium-seat[data-rank="'+rank+'"][data-visible=true]');
   await seat.waitFor();await seat.locator("[data-podium-fit]").waitFor();
   await p.waitForFunction(rank=>{const canvas=document.querySelector('.reveal-podium-seat[data-rank="'+rank+'"] .direct-podium-character canvas');if(!canvas)return false;const c=document.createElement("canvas");c.width=c.height=32;const x=c.getContext("2d");x.drawImage(canvas,0,0,32,32);return x.getImageData(0,0,32,32).data.some((v,i)=>i%4===3&&v>40)},rank);
   const samples=[];
   for(let k=0;k<3;k++){if(k)await p.waitForTimeout(320);const v=await seat.evaluate(readPixels);verify(v,mode+" "+shape+" rank "+rank+" motion "+k);samples.push(v);}
   during[rank]=samples;
   if(recording)await p.screenshot({path:"podium-audit/"+shape+"-"+mode+"-rank-"+rank+"-motion.png"});
  }
  await p.locator('.podium-cinema[open][data-stage="complete"]').waitFor();
  const settle=[];
  for(let k=0;k<3;k++){if(k)await p.waitForTimeout(650);
   const sample=[];for(const rank of [1,2,3]){const seat=d.locator('.reveal-podium-seat[data-rank="'+rank+'"]');const v=await seat.evaluate(readPixels);verify(v,mode+" "+shape+" rank "+rank+" settled "+k);sample.push(v);}
   const h=sample.map(v=>v.paintedHeight);assert(Math.max(...h)/Math.min(...h)<=1.17,"all rank heights comparable "+JSON.stringify(h));settle.push(sample);
  }
  for(const rank of [1,2,3]){const heights=[...during[rank],...settle.map(s=>s[rank-1])].map(v=>v.paintedHeight);assert(Math.max(...heights)/Math.min(...heights)<=1.17,"pose height stable across start/mid/end "+shape+" "+rank+" "+JSON.stringify(heights));}
  const geometry=await d.evaluate(el=>{const rect=e=>e.getBoundingClientRect(),score=rect(el.querySelector(".direct-stage-banner p")),trophy=rect(el.querySelector(".podium-trophy"));return {gap:trophy.top-score.bottom,pedestals:[...el.querySelectorAll(".podium-pedestal")].map(x=>({bottom:rect(x).bottom,top:rect(x).top})),viewport:innerHeight,scroll:document.documentElement.scrollWidth,width:innerWidth}});
  assert(geometry.gap>=8,"winner score/trophy visible gap "+JSON.stringify(geometry));assert(geometry.pedestals.every(x=>x.bottom<=height+1),"steps fully visible "+JSON.stringify(geometry));assert(geometry.scroll<=geometry.width+1);
  console.log("ACTUAL PODIUM FRAMES",shape,mode,width,height,JSON.stringify({during,settle,geometry}));
  await p.screenshot({path:"podium-audit/"+shape+"-"+mode+"-"+width+"x"+height+"-final.png"});
  if(shape==="reported"){
   await p.setViewportSize({width:1024,height:768});await p.waitForTimeout(450);
   const resized=[];for(const rank of [1,2,3]){const v=await d.locator('.reveal-podium-seat[data-rank="'+rank+'"]').evaluate(readPixels);verify(v,"resize rank "+rank);resized.push(v);}
   assert(Math.max(...resized.map(v=>v.paintedHeight))/Math.min(...resized.map(v=>v.paintedHeight))<=1.17);
   await p.screenshot({path:"podium-audit/reported-resized-1024.png"});
   await p.setViewportSize({width:689,height:541});await p.waitForTimeout(450);
   for(const rank of [1,2,3])verify(await d.locator('.reveal-podium-seat[data-rank="'+rank+'"]').evaluate(readPixels),"resize back rank "+rank);
   await p.screenshot({path:"podium-audit/reported-resized-back-689.png"});
  }
  assert.deepEqual(errors,[]);
  await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});
  const video=p.video();await ctx.close();if(video)await fs.rename(await video.path(),"podium-audit/"+mode+"-689x541-stable-podium.webm");
 }
}finally{await browser.close();}
