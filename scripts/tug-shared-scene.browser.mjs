import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:3000";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-webgl"]});
const q={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000};
try{
 for(const surface of ["host","match","tv"])for(const direction of [0,1,null,"reduced"]){
  const reduced=direction==="reduced",winner=reduced?1:direction;
  const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:reduced?"reduce":"no-preference"});
  await ctx.addInitScript(({surface})=>{
   window.__tugEvidence=[];
   if(surface==="match")sessionStorage.setItem("quest.duel.v1","11111111-1111-4111-8111-111111111111");
   new MutationObserver(()=>{
    const scene=document.querySelector(".cq-tug-scene[data-tug-motion]");
    if(scene)window.__tugEvidence.push({direction:scene.dataset.tugMotion,
      roles:[...scene.querySelectorAll("[data-tug-role]")].map(e=>e.dataset.tugRole),
      wave:!!scene.querySelector(".cq-tug-rope-wave"),
      clips:[...scene.querySelectorAll(".race-hero")].map(e=>e.getAttribute("data-reaction")),
      transitions:[...scene.querySelectorAll(".race-hero")].map(e=>getComputedStyle(e).transitionProperty)});
   }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["data-tug-motion","data-tug-role"]});
  },{surface});
  const sides=[0,1].map(i=>({players:1,hits:i===winner?2:1,roundHits:i===winner?1:0,hero:i?"panda":"fox"}));
  const board=sides.map((s,i)=>({id:"p"+i,name:i?"Tide player":"Blaze player",team:i,score:s.hits*500,previous:500,
   hits:s.hits,answered:true,look:{characterId:s.hero,color:i?"teal":"red",item:"none"},
   last:{correct:i===winner,points:i===winner?500:0,value:["a"],ms:250,streak:1}}));
  const feed={title:"Synthetic Tug",mode:"Tug of War",phase:"reveal",round:2,total:5,left:0,
   players:board.map(p=>({name:p.name,hero:p.look.characterId,score:p.score,ready:true})),action:{kind:"tug",sides}};
  await ctx.route("**/rest/v1/rpc/**",async route=>{
   const req=route.request(),name=new URL(req.url()).pathname.split("/").at(-1);
   const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   let data=null;
   if(name==="classroom")data={host:true,mine:null,phase:"reveal",idx:1,total:5,title:"Synthetic Tug",left:0,q,board,paused:false,autoNext:false,arena:"tug",teamCount:2,gradedTotal:5};
   if(name==="room_watch_action"||name==="room_watch_bingo")data=feed;
   if(name==="quest_match")data={...feed,mode:"tug",round:1,seat:0,submitted:true,code:"synthetic",
     players:board.map(p=>({name:p.name,hero:p.look.characterId,score:p.score,ready:true,team:p.team}))};
   return route.fulfill({status:200,headers,json:data});
  });
  const page=await ctx.newPage();
  page.on("pageerror",e=>console.error("Tug browser error",surface,direction,e.message));
  console.log("Checking shared Tug scene",surface,direction);
  // Keep the 1.25s host pull open while slower browsers inspect and capture it.
  if(surface==="host"){
   await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
   await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  }
  await page.goto(base+(surface==="host"?"/room/1000001":surface==="tv"?"/watch#room:33333333-3333-4333-8333-333333333333":"/match?mode=tug"));
  if(surface==="host"){
   await page.locator(".cq-tug-scene").first().waitFor();
   await page.clock.runFor(850);
  }
  const active=!reduced&&direction!==null;
  const field=page.locator(active?".cq-tug-scene[data-tug-motion]":".cq-tug-scene").first();
  await field.waitFor({timeout:25000});
  const rope=field.locator(".hemp");
  await rope.locator("svg.cq-tug-rope-wave").waitFor();
  if(active)await rope.locator("animate").first().waitFor({state:"attached"});
  assert.equal(await rope.locator("animate").count(),active?3:0);
  assert.deepEqual(await rope.evaluate(el=>{
    const css=getComputedStyle(el),svg=getComputedStyle(el.querySelector("svg"));
    return [css.backgroundImage,css.backgroundColor,css.boxShadow,svg.opacity,el.querySelectorAll("svg").length];
  }),["none","rgba(0, 0, 0, 0)","none","1",1]);
  assert.ok(await rope.locator("div i").isVisible());
  if(process.env.PROOF_DIR)await field.screenshot({path:process.env.PROOF_DIR+"/tug-"+surface+"-"+(direction??"idle")+".png"});
  if(reduced){
    assert.equal(await rope.locator("div").evaluate(el=>getComputedStyle(el).transitionDuration),"0s");
    await ctx.close();console.log("PASS reduced rope",surface);continue;
  }
  if(direction===null){
    assert.equal(await field.getAttribute("data-tug-motion"),null);
    await ctx.close();console.log("PASS idle rope",surface);continue;
  }
  try{await page.waitForFunction(()=>window.__tugEvidence.length>0,undefined,{timeout:10000});}catch(e){console.error("Page state",surface,direction,(await page.locator("body").innerText()).slice(0,1600));throw e;}
  const evidence=await page.evaluate(()=>window.__tugEvidence);
  assert.ok(evidence.some(e=>e.direction===(direction===0?"left":"right")&&e.wave&&
    e.roles[direction]==="puller"&&e.roles[1-direction]==="dragged"&&
    e.clips[direction]==="Cheer"&&e.clips[1-direction]==="Sad"&&
    e.transitions.every(t=>t.includes("transform"))),surface+" shared direction/roles/wave");
  if(surface!=="host"){
   const scene=page.locator(".cq-tug-scene[data-tug-motion]");
   assert.equal(await scene.count(),1);
   const clips=await scene.locator(".race-hero").evaluateAll(es=>es.map(e=>e.getAttribute("data-reaction")));
   assert.equal(clips[direction],"Cheer");assert.equal(clips[1-direction],"Sad");
  }
  await ctx.close();console.log("PASS shared Tug scene",surface,direction===0?"left":"right");
 }
}finally{await browser.close()}
