import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
await fs.mkdir("ceremony-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
async function observeFade(ctx){await ctx.addInitScript(()=>{
 window.__rankFades=[];
 const start=()=>{let last="";new MutationObserver(()=>{
  const modal=document.querySelector(".rank-ceremony[open]"),stage=modal?.dataset.stage||"closed";
  if(stage===last)return;last=stage;
  if(stage==="fading")window.__rankFades.push({time:Date.now(),disabled:!!document.querySelector(".stage-tools .primary")?.disabled});
 }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["data-stage","disabled","open"]});};
 if(document.documentElement)start();else document.addEventListener("DOMContentLoaded",start,{once:true});
});}

const externalBlocked=r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort();
async function finalRows(dialog){
  const values=await dialog.locator(".ceremony-row").evaluateAll(rows=>rows.map(row=>({name:row.querySelector(".ceremony-name").innerText.split(/[↑↓]/)[0].trim(),score:Number(row.querySelector(".ceremony-score").innerText.replaceAll(",",""))})));
  assert.equal(values.length,30);assert.deepEqual(values.map(p=>p.score),values.map(p=>p.score).sort((a,b)=>b-a));
  return values;
}
async function podium(page,expected,tag){
  const d=page.locator(".podium-cinema[open]");await d.waitFor({timeout:30000});
  for(const [rank,n] of [[3,1],[2,2],[1,3]]){
    await d.locator(`.reveal-podium-seat[data-rank="${rank}"][data-visible=true]`).waitFor({timeout:30000});
    assert.equal(await d.locator(".reveal-podium-seat[data-visible=true]").count(),n);
    assert.equal(await d.locator(`.reveal-podium-seat[data-rank="${rank}"] .podium-player-name`).innerText(),expected[rank-1].name);
    await page.screenshot({path:"ceremony-audit/"+tag+"-podium-"+rank+".png"});
  }
  await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});
  assert.equal(await page.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]").count(),3);
}
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"no-preference"});
 await ctx.route("**/*",externalBlocked);
 const p=await ctx.newPage();p.setDefaultTimeout(30000);await p.goto(base+"/demo?mode=classic");await p.getByRole("button",{name:/Start game/}).click();
 for(let i=0;i<5;i++){
   const reveal=p.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();await p.waitForTimeout(i===0?6500:2000);await reveal.click();
   const d=p.locator(".rank-ceremony[open]");await d.waitFor();
   await p.locator('.rank-ceremony[data-stage="final"][open]').waitFor();
   const rows=await finalRows(d);assert.equal(await p.locator(".stage-tools .primary").isDisabled(),true);
   await p.waitForTimeout(700);assert.equal(await d.getAttribute("data-stage"),"final");
   await d.getByRole("button",{name:i===4?/Show podium/:/Next question/}).click();
   await d.waitFor({state:"hidden"});if(i===4)await podium(p,rows,"combined-manual");
 }
 await ctx.close();
 // Authoritative RPC-style synthetic fixture: 30 fake players, two questions,
 // ready immediately after answer reveal to stress the minimum Auto Next delay.
 const ctx2=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"no-preference"});await observeFade(ctx2);
 let phase="open",idx=0,ticks=0,manualCalls=0,nextOpenAt=0,advanceTimes=[];
 const question={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer."};
 const board=()=>Array.from({length:30},(_,i)=>({id:"player-"+i,name:"Sample player "+(i+1),score:(idx+1)*1000+(i*37)%1000,previous:idx*1000+((29-i)*31)%1000,answered:true,look:{characterId:"fox",color:i%2?"red":"blue",item:"none"},streak:1,last:{value:["a"],points:1000,ms:200,correct:true,streak:1}}));
 await ctx2.route("**/*",async r=>{
  const req=r.request(),url=req.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS"){await r.fulfill({status:204,headers});return;}
   const {op}=req.postDataJSON();let data=true;
   if(op==="state")data={host:true,mine:null,phase,idx,title:"Combined auto fixture",total:2,left:30000,q:question,board:board(),paused:false,countdown:0,autoNext:true,autoDelay:5,autoReady:phase!=="finished"&&(phase!=="open"||idx===0||Date.now()>=nextOpenAt),autoWait:0};
   if(op==="auto_tick"){ticks++;if(phase==="open")phase="reveal";else if(idx===0){advanceTimes.push(Date.now());phase="open";idx=1;nextOpenAt=Date.now()+1500;}else{advanceTimes.push(Date.now());phase="finished";}}
   if(op==="advance")manualCalls++;
   await r.fulfill({status:200,json:data,headers});return;
  }
  await externalBlocked(r);
 });
 const p2=await ctx2.newPage();p2.setDefaultTimeout(30000);await p2.goto(base+"/room/1000001");
 for(let round=0;round<2;round++){
   const d=p2.locator(".rank-ceremony[open]");await d.waitFor();const baseline=round*2+1;assert.equal(ticks,baseline);
   await p2.waitForTimeout(3500);assert.equal(ticks,baseline,"server ready cannot bypass staged ranking");
   await p2.locator('.rank-ceremony[data-stage="final"][open]').waitFor();
   const rows=await finalRows(d);
   await d.waitFor({state:"hidden"});if(round===1)await podium(p2,rows,"combined-auto");
   else await p2.waitForTimeout(500);
 }
 assert.equal(ticks,4,"exactly one reveal and one advance per question");assert.equal(manualCalls,0);const fades=await p2.evaluate(()=>window.__rankFades);assert.equal(fades.length,2);assert.ok(fades.every((f,i)=>f.disabled&&advanceTimes[i]>=f.time+300),"each auto RPC follows actual observed disabled fade");
 await ctx2.close();
 console.log("Combined 30-player manual five-round and auto two-round simulations passed.");
}finally{await browser.close();}
