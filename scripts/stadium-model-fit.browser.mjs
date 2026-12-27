import assert from "node:assert/strict";import fs from "node:fs/promises";import {chromium} from "playwright";
await fs.mkdir("podium-audit",{recursive:true});const browser=await chromium.launch({args:["--no-sandbox"]}),base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
try{
 for(const [width,height] of [[1440,900],[622,420],[375,900]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference"});
  await ctx.route("**/*",async route=>{const req=route.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    const {op}=req.postDataJSON();const board=[["p1","Nephi winner",3000,"scripture-nephi"],["p2","Panda second",2700,"panda"],["p3","Lehi third",2400,"scripture-lehi"]].map(([id,name,score,characterId])=>({id,name,score,previous:score-500,answered:true,look:{characterId,color:"pink",item:"none",hair:"buns"},streak:1,last:{value:["a"],points:500,ms:200,correct:true,streak:1}}));
    const q={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer."};
    const data=op==="state"?{host:true,mine:null,phase:"finished",idx:4,title:"Synthetic model fit check",total:5,left:0,q,board,paused:false,countdown:0}:true;
    await route.fulfill({status:200,json:data,headers});return;
   }if(url.startsWith(base)||/^(data:|blob:)/.test(url))await route.continue();else await route.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(35000);await p.goto(base+"/room/1000001");
  const d=p.locator('.podium-cinema[open][data-stage="complete"]');await d.waitFor();
  const boxes=[];
  for(const rank of [1,2,3]){
   const seat=d.locator('.reveal-podium-seat[data-rank="'+rank+'"]');
   await seat.locator("[data-podium-fit]").waitFor();const metrics=JSON.parse(await seat.locator("[data-podium-fit]").getAttribute("data-podium-fit"));
   assert.ok(metrics.height>=.58&&metrics.height<=.96,"actual pixel height in safe range");
   assert.ok(metrics.top<=.99&&metrics.left>=.01&&metrics.right<=.99,"no original silhouette crop");
   const rect=await seat.locator(".direct-podium-character").evaluate(x=>x.getBoundingClientRect().height);
   boxes.push({rank,height:metrics.height*rect,...metrics});
  }
  console.log("FIT",width,height,JSON.stringify(boxes));
  assert.ok(boxes[1].height>=boxes[0].height*.78,"second place actual rendered silhouette comparable with champion");
  await p.screenshot({path:"podium-audit/"+width+"-panda-nephi-fit.png"});
  await d.getByRole("button",{name:"Return to results"}).click();await d.waitFor({state:"hidden"});await ctx.close();
 }
}finally{await browser.close();}
