import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
await fs.mkdir("ceremony-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const externalBlocked=r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort();
async function finalRows(dialog){
  const values=await dialog.locator(".ceremony-row").evaluateAll(rows=>rows.map(row=>({name:row.querySelector(".ceremony-name > b").innerText.trim(),score:Number(row.querySelector(".ceremony-score").innerText.replaceAll(",",""))})));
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
   assert.equal(await d.getByRole("button",{name:/Next question|Show podium/}).count(),0);
   await d.getByRole("button",{name:"Return to results",exact:true}).click();
   await d.waitFor({state:"hidden"});
   await p.locator(".round-review .round-question").waitFor();
   assert.equal(await p.locator(".stage-tools .primary").isDisabled(),false);
   await p.getByRole("button",{name:i===4?/Show podium/:/Next question/}).click();
   if(i===4)await podium(p,rows,"combined-manual");
 }
 // Phase 4 Class Review remains available after closing the podium. A review
 // reveal is local practice, never an update to the authoritative scores.
 const originalScores=await p.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]").allTextContents();
 assert.equal(originalScores.length,3,"three authoritative podium scores before review");
 const review=p.getByRole("button",{name:"Review with class",exact:true});await review.click();
 const practice=p.getByRole("dialog",{name:"Class review"});await practice.waitFor();
 await practice.getByText(/Practice together without changing grades or rankings/).waitFor();
 const missed=practice.getByRole("button",{name:/Practice missed questions/});
 if(await missed.count())await missed.click();else await practice.getByRole("button",{name:/Practice all/}).click();
 await practice.getByRole("button",{name:"Reveal answer",exact:true}).click();
 await practice.getByText("Answer revealed",{exact:true}).waitFor();
 await p.screenshot({path:"ceremony-audit/phase4-class-review.png"});
 await practice.getByRole("button",{name:"Close",exact:true}).click();await practice.waitFor({state:"hidden"});
 assert.deepEqual(await p.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]").allTextContents(),originalScores,"Phase 4 practice cannot modify original rankings");
 await ctx.close();
 // Authoritative RPC-style synthetic fixture: 30 fake players, two questions,
 // ready immediately after answer reveal to stress the minimum Auto Next delay.
 const ctx2=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"no-preference"});
 let phase="open",idx=0,ticks=0,manualCalls=0,nextOpenAt=0;
 const question={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer."};
 const board=()=>Array.from({length:30},(_,i)=>({id:"player-"+i,name:"Sample player "+(i+1),score:(idx+1)*1000+(i*37)%1000,previous:idx*1000+((29-i)*31)%1000,answered:true,look:{characterId:"fox",color:i%2?"red":"blue",item:"none"},streak:1,last:{value:["a"],points:1000,ms:200,correct:true,streak:1}}));
 await ctx2.route("**/*",async r=>{
  const req=r.request(),url=req.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS"){await r.fulfill({status:204,headers});return;}
   const {op}=req.postDataJSON();let data=true;
   if(op==="state")data={host:true,mine:null,phase,idx,title:"Combined auto fixture",total:2,left:30000,q:question,board:board(),paused:false,countdown:0,autoNext:true,autoDelay:5,autoReady:phase!=="finished"&&(phase!=="open"||idx===0||Date.now()>=nextOpenAt),autoWait:0};
   if(op==="auto_tick"){if(phase==="reveal")assert.equal(await p2.locator(".rank-ceremony[open]").count(),0,"no automatic advance while focus is visible");ticks++;if(phase==="open")phase="reveal";else if(idx===0){phase="open";idx=1;nextOpenAt=Date.now()+1500;}else phase="finished";}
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
   assert.equal(ticks,baseline,"no RPC while focus is visible");
   await d.waitFor({state:"hidden"});await p2.locator(".round-review .round-question").waitFor();
   await p2.waitForTimeout(2600);assert.equal(ticks,baseline,"fresh reading hold after focus closes");
   if(round===1)await podium(p2,rows,"combined-auto");
 }
 assert.equal(ticks,4,"exactly one reveal and one advance per question");assert.equal(manualCalls,0);
 await ctx2.close();
 console.log("Combined 30-player manual five-round and auto two-round simulations passed.");
}finally{await browser.close();}
