import assert from "node:assert/strict";
import {chromium} from "playwright";
// Synthetic finished room only; no production data or credentials.
const base=process.env.BINGO_BASE||"http://127.0.0.1:3000";
const mock="http://127.0.0.1:54321";
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined,args:["--no-sandbox"]});
const card=[1,16,31,46,61,2,17,32,47,62,3,18,33,48,63,4,19,34,49,64,5,20,35,50,65];
const board=Array.from({length:12},(_,i)=>({id:"p"+i,name:"Player "+(i+1),score:2000-i*93,previous:1000-i*70,answered:true,team:null,hits:5,look:{characterId:"fox",color:"red",item:"none"},streak:0}));
try{
 for(const [width,height] of [[390,844],[768,1024],[820,1180],[834,1194],[1024,1366],[1366,900]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  await ctx.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    let data=null;
    if(url.includes("/classroom"))data={host:true,mine:null,phase:"finished",idx:4,total:5,title:"Synthetic Bingo",left:0,board,paused:false,autoNext:false,presentation:"quick",bingo:{sharedDraws:true,winners:["Player 1"],winnerBonus:50,draws:5,teamCount:0,casual:false}};
    else if(url.includes("/bingo_spotlight"))data={card,marked:[1,2,3,4,5],away:0,name:"Player 1",look:board[0].look,lastDraw:5};
    else if(url.includes("/bingo_signal"))data={letters:[..."BINGO"],near:0,progress:100};
    await route.fulfill({status:200,json:data,headers});return;
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
  });
  const page=await ctx.newPage();await page.goto(base+"/room/1000001");
  await page.locator(".bingo-results .rank-standings .cq-spot-grid").waitFor({timeout:30000});
  const spot=page.locator(".bingo-results .rank-standings .cq-bingo-spotlight");
  assert.equal(await spot.locator(".cq-spot-owner").getAttribute("data-hero"),"fox");
  assert.equal(await spot.locator("[data-marked=true]").count(),5);
  assert(await spot.locator("[data-marked=true]").first().evaluate(el=>{
   const mark=getComputedStyle(el,"::before");
   return mark.display!=="none"&&mark.borderRadius==="50%"&&mark.backgroundImage.includes("radial-gradient")&&mark.animationName==="none";
  }),"reduced motion retains static glass markers");
  if(process.env.PROOF_DIR)await spot.screenshot({path:process.env.PROOF_DIR+"/winner-"+width+".png"});
  await page.getByRole("button",{name:"Everyone",exact:true}).click();
  const sizes=await page.evaluate(()=>{
   const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
   const root=document.querySelector(".bingo-results"),stand=root.querySelector(".rank-standings"),pod=root.querySelector(":scope > .sheet"),spot=stand.querySelector(".cq-bingo-spotlight"),rows=[...stand.querySelectorAll(".rank-row")];
   return {root:rect(root),stand:rect(stand),pod:rect(pod),spot:rect(spot),rows:rows.map(row=>({row:rect(row),name:rect(row.querySelector(".rank-name")),score:rect(row.querySelector(".rank-points"))})),scroll:document.documentElement.scrollWidth,viewport:innerWidth};
  });
  assert.ok(sizes.stand.w>=sizes.root.w*.92,"standings use the available width");
  assert.ok(sizes.pod.w>=sizes.root.w*.92,"podium uses the available width");
  assert.ok(sizes.scroll<=sizes.viewport+1,"no horizontal page overflow");
  assert.ok(sizes.rows.length===12);
  for(const {row,name,score} of sizes.rows){
   assert.ok(name.w>=32&&name.right<=score.x+1&&score.right<=row.right+1,"name and score stay inside each row");
  }
  const first=sizes.rows[0].row;
  assert.ok(first.x>=sizes.spot.right-1||first.y>=sizes.spot.bottom-1,"card and ranks do not overlap");
  console.log("PASS",width,height,"standings width",Math.round(sizes.stand.w));
  await ctx.close();
 }
}finally{await browser.close();}
