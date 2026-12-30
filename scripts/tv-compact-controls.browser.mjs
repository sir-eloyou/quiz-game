import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";

const ticket="33333333-3333-4333-8333-333333333333",base="http://127.0.0.1:3000";
const prompt="What can we learn from working together to solve a challenge?";
const lanes=[
 ["group","classic",320,760],["group","classic",390,844],["group","classic",768,1024],["group","classic",844,390],["group","classic",1280,720],["group","classic",1920,1080],
 ["duel","racing",390,844],["duel","racing",1920,1080],
 ["room","Boss Battle",768,1024],["room","Tug of War",1280,720],
 ["demo","Classic",390,844],
];
const browser=await chromium.launch({headless:true,executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-dev-shm-usage","--disable-webgl","--disable-gpu"]});
await mkdir("tv-compact-review",{recursive:true});let checks=0;
const equal=(a,b)=>{assert.deepEqual(a,b);checks++},ok=(v,m)=>{assert(v,m);checks++};
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
function data(mode,showPrompt=true){
 const players=[{name:"Blue Comet",hero:"fox",score:850},{name:"Sunny Owl",hero:"cat",score:600}];
 return {title:"Synthetic live quiz",mode,phase:"open",round:2,total:15,left:19000,prompt:showPrompt?prompt:null,players,options:["PRIVATE_ANSWER"],key:"PRIVATE_KEY",...(mode==="Boss Battle"?{action:{kind:"boss",health:6,hits:1,roundHits:0}}:mode==="Tug of War"?{action:{kind:"tug",sides:[{players:1,hits:1,roundHits:0,hero:"fox"},{players:1,hits:0,roundHits:0,hero:"cat"}]}}:{})};
}
try{
 for(const [route,mode,width,height] of lanes){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  await ctx.addInitScript(()=>{localStorage.setItem("quiz-sound","on");localStorage.setItem("quiz-music","on");localStorage.setItem("cq-data-saver-v1","on");});
  const expected=route==="group"?"quest_group_watch":route==="duel"?"quest_watch":"room_watch_action";
  const publicMatch=["group","duel"].includes(route);let reads=0,showPrompt=true,revoked=false;
  await ctx.route("**/*",async r=>{
   const req=r.request(),u=req.url();if(u.includes("/rest/v1/rpc/")){
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    equal(u.split("/").at(-1),expected);equal(req.postDataJSON(),{ticket_id:ticket});reads++;
    return r.fulfill({status:200,headers:cors,body:JSON.stringify(revoked?null:data(mode,showPrompt))});
   }if(u.startsWith(base)||u.startsWith("data:")||u.startsWith("blob:"))return r.continue();return r.abort();
  });
  if(route==="demo")await ctx.addInitScript(({ticket,feed})=>{const channel=new BroadcastChannel("cq.demo."+ticket);channel.onmessage=()=>channel.postMessage(feed);},{ticket,feed:data(mode)});
  const page=await ctx.newPage();const url=base+"/watch#"+(route==="duel"?"":route+":")+ticket;
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:120000});
  const group=page.getByRole("group",{name:"Spectator controls",exact:true});await group.waitFor({timeout:30000});
  const finale=group.getByRole("button",{name:"Finale sound off",exact:true});await finale.waitFor({timeout:30000});
  const full=group.getByRole("button",{name:"Fullscreen",exact:true});await full.waitFor({timeout:30000});
  const question=page.getByRole("region",{name:"Current question",exact:true});await question.waitFor();
  equal(await question.locator(".tv-question-text").innerText(),prompt);ok(await question.getByText("Question 2 of 15").isVisible());ok(await question.getByText(/Time left/).isVisible());ok(!(await page.locator("body").innerText()).includes("PRIVATE_"));
  ok(await page.locator(".tv-status").getByText("2 players").isVisible());ok(await page.locator(".tv-status").getByText("● Live").isVisible());
  equal(await group.getByRole("button").count(),publicMatch?4:2);
  if(mode!=="racing")ok(await page.locator(".match-board").isVisible());
  const shape=await page.evaluate(()=>{
   const h=document.querySelector(".quest-tv > header"),r=h.getBoundingClientRect(),status=document.querySelector(".tv-status").getBoundingClientRect(),buttons=[...document.querySelectorAll(".tv-controls button")].map(x=>x.getBoundingClientRect()),q=document.querySelector(".tv-question-card").getBoundingClientRect();
   const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
   const intersects=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
   return {header:r.height,rows:new Set(buttons.map(b=>Math.round(b.top))).size,oneRow:buttons.every(b=>Math.abs(b.top-buttons[0].top)<=1),touch:buttons.every(b=>b.width>=44&&b.height>=44),within:buttons.every(b=>inside(b,r)),separate:buttons.every(b=>!intersects(b,status)),questionClear:q.top>=r.bottom-1,overflow:document.documentElement.scrollWidth>innerWidth+1,intersect:buttons.some((b,i)=>buttons.slice(i+1).some(x=>intersects(b,x)))};
  });
  ok(shape.touch,JSON.stringify(shape));ok(shape.oneRow,JSON.stringify(shape));ok(shape.within&&shape.separate&&shape.questionClear,JSON.stringify(shape));ok(!shape.overflow&&!shape.intersect,JSON.stringify(shape));
  equal(await finale.getAttribute("aria-pressed"),"false");equal(await finale.getAttribute("title"),"Finale sound off");
  const music=group.getByRole("button",{name:"Game music off",exact:true}),effects=group.getByRole("button",{name:"Game effects off",exact:true});
  if(publicMatch){
   equal(await music.getAttribute("aria-pressed"),"false");equal(await effects.getAttribute("aria-pressed"),"false");
   await music.click();const musicOn=group.getByRole("button",{name:"Game music on",exact:true});await musicOn.waitFor();equal(await musicOn.getAttribute("aria-pressed"),"true");equal(await musicOn.getAttribute("title"),"Game music on");ok(await effects.isVisible());ok(await finale.isVisible());
   await effects.click();const effectsOn=group.getByRole("button",{name:"Game effects on",exact:true});await effectsOn.waitFor();ok(await musicOn.isVisible());ok(await finale.isVisible());
   await effectsOn.click();await effects.waitFor();await musicOn.click();await music.waitFor();
  }else {equal(await music.count(),0);equal(await effects.count(),0)}
  await finale.click();const finaleOn=group.getByRole("button",{name:"Finale sound on",exact:true});await finaleOn.waitFor();equal(await finaleOn.getAttribute("aria-pressed"),"true");
  if(publicMatch){ok(await music.isVisible());ok(await effects.isVisible())}
  await page.screenshot({path:`tv-compact-review/${route}-${mode.replaceAll(" ","-")}-${width}x${height}.png`});
  await finaleOn.click();await finale.waitFor();
  equal(await page.evaluate(()=>[localStorage.getItem("quiz-sound"),localStorage.getItem("quiz-music")]),["on","on"]);
  if(route==="group"&&width===390){
   await full.click();const exit=group.getByRole("button",{name:"Exit fullscreen",exact:true});await exit.waitFor({timeout:10000});equal(await exit.getAttribute("aria-pressed"),"true");ok(await page.evaluate(()=>!!document.fullscreenElement));await exit.click();await full.waitFor();equal(await full.getAttribute("aria-pressed"),"false");
   showPrompt=false;await question.waitFor({state:"hidden"});ok(await page.locator(".match-board").isVisible());revoked=true;await page.getByText("This TV link is unavailable. Ask the person sharing for a new link.").waitFor();equal(await group.getByRole("button",{name:/Game music|Game effects|Finale sound/}).count(),0);
  }
  if(route!=="demo")ok(reads>0);
  console.log("PASS",route,mode,width,height,"header",Math.round(shape.header),"rows",shape.rows);
  await ctx.close();
 }
 console.log(checks+" checks passed (synthetic spectator feeds; existing fullscreen, audio states and privacy)");
}finally{await browser.close()}
