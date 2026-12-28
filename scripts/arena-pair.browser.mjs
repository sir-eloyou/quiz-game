import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
await fs.mkdir("arena-pair-evidence",{recursive:true});
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl"]});
const local=r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort();
const modeName=mode=>mode==="boss"?"Boss Battle":"Tug of War";
async function verify(d,mode,width,height){
 const scene=d.getByRole("region",{name:modeName(mode),exact:true}),board=d.getByRole("region",{name:"Leaderboard",exact:true});
 assert.equal(await scene.count(),1);assert.equal(await board.count(),1);
 await scene.waitFor();await board.waitFor();
 assert.equal(await d.locator(".ceremony-row").count(),30);
 const scores=(await d.locator(".ceremony-score").allTextContents()).map(x=>Number(x.replaceAll(",","")));
 assert.deepEqual(scores,scores.slice().sort((a,b)=>b-a));
 if(mode==="boss"){
  const meter=scene.getByRole("meter",{name:"Titan health"});
  const hp=Number(await meter.getAttribute("aria-valuemax")),left=Number(await meter.getAttribute("aria-valuenow"));
  assert.ok(hp>0&&left>=0&&left<=hp);assert.match(await scene.innerText(),/hits/);
 }else{
  assert.equal(await scene.locator(".pull-side").count(),2);
  assert.equal(await scene.locator(".hemp").count(),1);assert.match(await scene.innerText(),/Correct answers per player/);
 }
 const layout=await d.evaluate(el=>{
  const a=el.querySelector(".paired-arena-scene").getBoundingClientRect(),b=el.querySelector(".focus-normal-board").getBoundingClientRect(),first=el.querySelector(".ceremony-row").getBoundingClientRect(),box=el.getBoundingClientRect();
  return {overflow:el.scrollWidth>el.clientWidth+1,scene:{x:a.left,y:a.top,r:a.right,b:a.bottom},board:{x:b.left,y:b.top,r:b.right,b:b.bottom},row:{x:first.left,y:first.top,r:first.right,b:first.bottom},width:box.width,height:box.height};
 });
 assert.equal(layout.overflow,false,"no horizontal dialog overflow");
 const contained=await scene.evaluate(el=>{const p=el.getBoundingClientRect();return [...el.querySelectorAll("small,h2,strong,p,.hp-meter,.crystal,.pull-field")].every(n=>{const b=n.getBoundingClientRect();return b.left>=p.left-1&&b.right<=p.right+1&&b.top>=p.top-1&&b.bottom<=p.bottom+1})&&el.scrollWidth<=el.clientWidth+1});
 assert.ok(contained,"arena labels, model, hits, and health bar stay inside scene");
 if(width>=660){assert.ok(layout.scene.r<=layout.board.x+1,"scene and ranks side by side");assert.ok(layout.scene.b<=height+1,"scene visible");}
 else assert.ok(layout.scene.b<=layout.board.y+1,"phone stacks scene above ranks");
 assert.ok(layout.row.y<height,"at least one leaderboard row visible without scrolling");
 console.log("PAIRED",mode,width,height,JSON.stringify(layout));
 return scores;
}
try{
 for(const [width,height] of [[375,900],[689,541],[768,900],[1440,900]].filter(([w])=>!process.env.ARENA_WIDTH||String(w)===process.env.ARENA_WIDTH)){
  for(const mode of ["boss","tug"]){
   const record=!process.env.QUIZ_SKIP_VIDEO&&(width===689||width===1440);
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",...(record?{recordVideo:{dir:"arena-pair-evidence",size:{width,height}}}:{})});
   await ctx.route("**/*",local);const p=await ctx.newPage();p.setDefaultTimeout(25000);
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto(base+"/demo?mode="+mode);await p.getByRole("button",{name:/Start game/}).click();
   for(let i=0;i<2;i++){
    await p.getByRole("button",{name:/Reveal answers/}).waitFor();await p.getByText(/30\s*\/\s*30 answered/).waitFor({timeout:25000});await p.getByRole("button",{name:/Reveal answers/}).click();
    const d=p.locator(".rank-ceremony.paired-arena-ceremony[open]");await d.waitFor();
    await d.getByRole("button",{name:"Return to results",exact:true}).waitFor();
    const scores=await verify(d,mode,width,height);
    assert.equal(await p.locator(".stage-tools .primary").isDisabled(),true);
    await p.waitForTimeout(i===0?500:100);
    assert.equal(await d.getAttribute("data-stage"),"final");
    await p.screenshot({path:`arena-pair-evidence/${mode}-${width}-round-${i+1}.png`});
    for(const [name,count] of [["Top 5",5],["Top 10",10],["Everyone",30]]){await d.getByRole("button",{name,exact:true}).click();assert.equal(await d.locator(".ceremony-row").count(),count);}
    await d.getByRole("button",{name:"Return to results",exact:true}).click();await d.waitFor({state:"hidden"});await p.locator(".round-review .round-question").waitFor();
    const rb=p.locator(".round-review .rank-standings");await rb.getByRole("button",{name:"Everyone",exact:true}).click();
    const reviewScores=await rb.locator(".rank-points").evaluateAll(nodes=>nodes.map(n=>Number(n.firstChild.textContent.replaceAll(",",""))));
    assert.deepEqual(reviewScores,scores,"focus matches review score truth");
    if(i===0)await p.getByRole("button",{name:/Next question/}).click();
   }
   assert.deepEqual(errors,[]);
   const video=p.video();await ctx.close();if(video)await fs.rename(await video.path(),`arena-pair-evidence/${mode}-${width}.webm`);
  }
 }
 // Real host route with intercepted synthetic authoritative RPC responses. No production records.
 if(!process.env.ARENA_WIDTH||process.env.ARENA_WIDTH==="1440")for(const mode of ["boss","tug"]){
  const ctx=await browser.newContext({viewport:{width:689,height:541},reducedMotion:"reduce"});
  const question={kind:"Multiple choice",text:"Synthetic question",key:["a"],options:[{id:"a",text:"A"},{id:"b",text:"B"}],seconds:30,points:1000,note:"Synthetic answer"};
  let phase="reveal",idx=0,ticks=0,manual=0;
  const board=[{id:"p1",name:"Ada",score:1450,previous:500,hits:2,team:0,last:{value:["a"],points:950,correct:true,ms:200,streak:1}},{id:"p2",name:"Ari",score:1300,previous:1000,hits:1,team:1,last:{value:["a"],points:300,correct:true,ms:200,streak:1}},{id:"p3",name:"Bea",score:800,previous:800,hits:1,team:0},{id:"p4",name:"Sol",score:300,previous:300,hits:0,team:1}].map((p,i)=>({...p,answered:true,streak:1,look:{characterId:["panda","fox","cat","dino"][i],color:"blue",item:"none"}}));
  let p;
  await ctx.route("**/*",async r=>{const req=r.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
    const {op,args}=req.postDataJSON();let data=true;
    if(op==="state")data={host:true,mine:null,phase,idx,title:"Synthetic "+mode,total:2,left:30000,q:question,board,paused:false,countdown:0,autoNext:true,autoDelay:5,autoReady:idx===0,autoWait:0,gradedTotal:2,arena:mode,teamCount:mode==="tug"?2:0};
    if(op==="auto_tick"){assert.equal(args.phase,"reveal");assert.equal(await p.locator(".rank-ceremony[open]").count(),0);ticks++;phase="open";idx=1;}
    if(op==="advance")manual++;
    return r.fulfill({status:200,json:data,headers});
   }return local(r);
  });
  p=await ctx.newPage();await p.goto(base+"/room/1000001");
  const d=p.locator(".paired-arena-ceremony[open]");await d.waitFor();assert.equal(ticks,0);
  assert.deepEqual(await d.locator(".ceremony-score").allTextContents(),["1,450","1,300","800","300"]);
  const scene=d.getByRole("region",{name:modeName(mode),exact:true});
  if(mode==="boss"){const meter=scene.getByRole("meter",{name:"Titan health"});assert.equal(await meter.getAttribute("aria-valuemax"),"5");assert.equal(await meter.getAttribute("aria-valuenow"),"1");}
  else {assert.match(await scene.innerText(),/3 hits · 2 players/);assert.match(await scene.innerText(),/1 hits · 2 players/);assert.match(await scene.innerText(),/1\.50 vs 0\.50/);}
  await d.waitFor({state:"hidden"});await p.locator(".round-review .round-question").waitFor();await p.waitForTimeout(2600);assert.equal(ticks,0);
  await p.getByRole("button",{name:/Reveal answers/}).waitFor();assert.deepEqual({ticks,manual},{ticks:1,manual:0});
  await ctx.close();
  console.log("AUTO",mode,"one advance after scene and reading hold");
 }
}finally{await browser.close();}
