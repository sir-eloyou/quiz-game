import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3108",out="spectator-review-evidence";
await fs.mkdir(out,{recursive:true});
const test=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER||"/tmp/chromium",args:["--no-sandbox","--disable-webgl"]});
const ticket="11111111-1111-4111-8111-111111111111";
const cases=[["classic","/demo?mode=classic"],["racing","/demo?mode=racing"],["boss","/demo?mode=boss"],["tug","/demo?mode=tug"],["quick","/demo?presentation=quick"],["show","/demo?presentation=show"],["learn","/demo?presentation=learn"],["learning","/demo?set=learning"]];
try{
 for(const [mode,path] of cases){
  const ctx=await test.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(blob|data):/.test(r.request().url())?r.continue():r.abort());
  const host=await ctx.newPage(),tv=await ctx.newPage();
  host.setDefaultTimeout(20000);tv.setDefaultTimeout(20000);
  await host.goto(base+path);
  await host.locator(".spectator-share summary").click();
  await host.getByRole("checkbox",{name:/Show current question text/}).check();
  await host.getByRole("button",{name:"Get TV link",exact:true}).click();
  const url=await host.getByRole("textbox",{name:"Watch link",exact:true}).inputValue();
  assert(url.startsWith(base+"/watch#demo/"));
  assert.equal(await host.locator(".spectator-share svg").count(),0,"local demo cannot imply remote QR");
  await tv.setViewportSize({width:1366,height:768});
  await tv.goto(url);await tv.getByRole("heading",{name:"Host rehearsal · simulated players"}).waitFor();
  await tv.getByRole("button",{name:"Everyone",exact:true}).click();
  assert.equal(await tv.locator(".rank-row").count(),30);
  await tv.getByRole("button",{name:"Top 5",exact:true}).click();assert.equal(await tv.locator(".rank-row").count(),5);
  assert.ok(await tv.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(mode==="classic"){
   await host.screenshot({path:out+"/demo-tv-link-mobile.png"});
   await tv.screenshot({path:out+"/demo-tv-lobby-desktop.png"});
   await host.getByRole("button",{name:/Automatic round focus/}).click();await host.getByRole("button",{name:/Start game/}).click();await tv.getByRole("heading",{name:"Time left"}).waitFor();await tv.locator(".tv-current-question h2").waitFor();await tv.screenshot({path:out+"/demo-tv-question-desktop.png"});
   await host.getByRole("button",{name:"Pause",exact:true}).click();await tv.getByRole("heading",{name:"Paused"}).waitFor();
   await host.getByRole("button",{name:"Resume",exact:true}).click();
   await host.getByRole("button",{name:/Reveal answers/}).click();await tv.getByRole("heading",{name:"Scores released"}).waitFor();
   await tv.screenshot({path:out+"/demo-tv-reveal-desktop.png"});
   await tv.setViewportSize({width:390,height:844});await tv.screenshot({path:out+"/demo-tv-reveal-mobile.png"});
  }
  await host.getByRole("button",{name:"Disable watch link",exact:true}).click();await tv.getByText("This TV link is unavailable. Ask the host or a player for a new link.").waitFor();
  assert.equal(await tv.locator(".rank-row").count(),0);
  console.log("PASS Host demo TV",mode,"30 synthetic players, shared rank filters, immediate revocation");
  await ctx.close();
 }
 // Real host room route with synthetic isolated RPC adapter; backend SQL tested separately.
 const ctx=await test.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 let enabled=false,hostSeat=true,phase="lobby",watchCalls=0;
 const board=[{id:"private-token",name:"Private learner name",score:0,previous:0,answered:false,look:{characterId:"fox",color:"red",item:"none"},streak:0}];
 const question={kind:"Type answer",text:"PRIVATE_QUESTION",options:[],key:["PRIVATE_ANSWER"],seconds:30,points:1000};
 await ctx.route("**/*",async r=>{
  let req=r.request(),u=req.url();if(u.startsWith("http://127.0.0.1:54321/rest/v1/rpc/")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
   if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
   const name=u.split("/").pop(),data=req.postDataJSON();
   let response=null;
   if(name==="classroom"&&data.op==="state")response={host:hostSeat,mine:hostSeat?"":"private-token",phase,idx:phase==="lobby"?-1:0,title:"Private classroom",total:2,left:30000,q:phase==="lobby"?null:question,board,paused:false,countdown:0,autoNext:null};
   if(name==="quest_room_tv_link"){enabled=data.enabled;response=enabled?ticket:null}
   if(name==="quest_room_watch"){watchCalls++;if(enabled)response={title:"Live quiz",mode:"Boss Battle",phase,round:phase==="lobby"?0:1,total:2,left:25000,players:[{id:"seat-1",name:"Player 1",look:{characterId:"fox",color:"red",item:"none"},score:phase==="reveal"?1000:0}]}}
   return r.fulfill({status:200,json:response,headers});
  }
  if(u.startsWith(base)||/^(blob|data):/.test(u))return r.continue();return r.abort();
 });
 const host=await ctx.newPage();await host.goto(base+"/room/1000001");await host.locator(".spectator-share summary").click();
 await host.getByRole("button",{name:"Get TV link",exact:true}).click();
 const url=await host.getByRole("textbox",{name:"Watch link",exact:true}).inputValue();
 assert.equal(url,base+"/watch#room/"+ticket);assert.equal(await host.locator(".spectator-share svg").count(),1);
 await host.screenshot({path:out+"/host-room-tv-share-mobile.png"});
 await host.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async value=>window.__copiedTv=value}}));
 await host.getByRole("button",{name:"Copy watch link",exact:true}).click();assert.equal(await host.evaluate(()=>window.__copiedTv),url);
 const tv=await ctx.newPage();await tv.goto(url);await tv.getByRole("heading",{name:"Live quiz"}).waitFor();
 assert.equal(await tv.getByText("Private learner name",{exact:true}).count(),0);assert.equal(await tv.getByText("PRIVATE_QUESTION",{exact:true}).count(),0);
 phase="reveal";await tv.getByRole("heading",{name:"Scores released"}).waitFor();await tv.getByText("1,000",{exact:true}).waitFor();
 await tv.screenshot({path:out+"/host-room-tv-leaderboard-mobile.png"});
 const ceremony=host.locator("dialog.rank-ceremony[open]"); if(await ceremony.count()){await ceremony.getByRole("button",{name:"Return to results",exact:true}).click();await ceremony.waitFor({state:"hidden"});}
 await host.getByRole("button",{name:"Disable watch link",exact:true}).click();await tv.getByText("This TV link is unavailable. Ask the host or a player for a new link.").waitFor();assert(watchCalls>2);
 hostSeat=false;await host.goto(base+"/room/1000001?student=1");await host.evaluate(()=>sessionStorage.setItem("seat:1000001","synthetic-only"));await host.reload();await host.getByText("Private classroom",{exact:true}).waitFor();
 assert.equal(await host.locator(".spectator-share").count(),0);
 await ctx.close();console.log("PASS actual classroom host route fixture, QR/link/copy, student separation, read-only scoreboard/revoke");
}finally{await test.close()}
// Cinematic podium reuses the real existing GLB hero component; actual WebGL2
// evidence is checked separately to avoid mislabeling illustrations as 3D.
const gl=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER||"/tmp/chromium",args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 for (const [width,height] of [[390,844],[844,390],[1366,768]]){
  const ctx=await gl.newContext({viewport:{width,height},reducedMotion:"reduce"});
  await ctx.route("**/*",r=>{
   const u=r.request().url();if(u.startsWith("http://127.0.0.1:54321/rest/v1/rpc/quest_watch")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
    return r.fulfill({status:200,json:{title:"Synthetic TV final · 3D review",mode:"classic",phase:"finished",round:5,total:5,left:0,players:[{name:"Nova",hero:"panda",score:4900},{name:"River",hero:"fox",score:4300},{name:"Sage",hero:"ot-deborah",score:3600}]},headers});
   }
   return u.startsWith(base)||/^(blob|data):/.test(u)?r.continue():r.abort();
  });
  const p=await ctx.newPage();await p.goto(base+"/watch#"+ticket);
  const dialog=p.locator("dialog.podium-cinema[open]");await dialog.waitFor();await dialog.getByRole("button",{name:"Return to results",exact:true}).waitFor();
  const canvases=dialog.locator(".direct-podium-character canvas");
  try{await canvases.nth(2).waitFor({timeout:45000});}catch{console.log("LIMITATION WebGL 3D canvas not ready",width,await canvases.count());}
  await p.screenshot({path:out+"/tv-podium-"+width+"x"+height+".png"});
  const count=await canvases.count();
  console.log("TV podium proof",width,height,"WebGL canvas count",count);
  assert.equal(count,3,"3D canvas count");
  assert.equal(await dialog.locator("[data-rank][data-visible=true]").count(),3);
  assert.ok(await dialog.getByText("Nova",{exact:true}).count()>=1);
  await ctx.close();
 }
}finally{await gl.close()}
