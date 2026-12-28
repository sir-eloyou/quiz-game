import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000";
const out=process.env.QUIZ_TEST_OUTPUT||"host-compact-evidence";
const executablePath=process.env.QUIZ_TEST_BROWSER;
const args=["--no-sandbox","--disable-webgl"];
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({...executablePath?{executablePath}:{},args});
const cases=[[320,720],[390,844],[768,1024],[1366,768]];
const board=[{id:"p1",name:"Sample learner",score:1000,previous:0,answered:true,look:{characterId:"fox",color:"red",item:"none"},streak:1,last:{value:["a"],points:1000,ms:200,correct:true,streak:1}}];
const question={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000,note:"Mercury is closest."};
function fits(b,width){return b&&b.x>=-1&&b.x+b.width<=width+1&&b.height>=44}
async function shot(p,name){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:out+"/"+name+".png"})}
try{
 for(const [width,height] of cases){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  let ext=[];const errors=[];
  await ctx.route("**/*",r=>{let u=r.request().url();if((u.startsWith(base)&&["GET","HEAD","OPTIONS"].includes(r.request().method()))||/^(data|blob):/.test(u))return r.continue();ext.push(u);return r.abort()});
  const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on("pageerror",e=>errors.push(e.message));
  await p.goto(base+"/demo?mode=classic");
  const toolbar=p.locator(".host-room-toolbar"),more=toolbar.getByRole("button",{name:"More host controls"}),auto=toolbar.getByRole("button",{name:/Auto Next Questions/}),fullscreen=toolbar.getByRole("button",{name:"Fullscreen",exact:true});
  const secondary=toolbar.getByRole("group",{name:"Display, audio and demo controls"});
  const focus=toolbar.getByRole("button",{name:/Automatic round focus/});
  await toolbar.waitFor();
  await p.getByRole("button",{name:/Start game/}).waitFor();
  assert.equal(await more.isVisible(),width<1080);
  assert.equal(await focus.isVisible(),width>=1080);
  for(const l of [auto,fullscreen,...(width<1080?[more]:[])])assert.ok(fits(await l.boundingBox(),width),"host target must fit and be >=44px");
  const lobby=await toolbar.boundingBox();assert.ok(lobby.height<=65,"single-row compact host header");
  const identity=await toolbar.locator(".host-room-identity").boundingBox(),back=await toolbar.locator(".host-room-identity a").boundingBox(),tools=await toolbar.locator(".host-room-tools").boundingBox();
  assert.ok(Math.abs(back.x-lobby.x)<=2&&Math.abs(identity.x-lobby.x)<=2,"back/identity begin at the host header left edge");
  assert.ok(Math.abs(back.y-tools.y)<=3&&Math.abs(tools.x+tools.width-lobby.x-lobby.width)<=2,"identity and controls share one aligned top row");
  if(width<1080){const menu=await more.boundingBox();assert.ok(Math.abs(menu.x+menu.width-lobby.x-lobby.width)<=2,"More aligns with the right edge");}
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await shot(p,"after-host-"+width+"-lobby");
  if(width<1080){
   await more.focus();await more.press("Enter");
   await secondary.waitFor();
   const b=await secondary.boundingBox();assert.ok(b.x>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1);
   assert.ok(await focus.evaluate(el=>document.activeElement===el));
   await shot(p,"after-host-"+width+"-more");
   await p.keyboard.press("Escape");assert.equal(await more.getAttribute("aria-expanded"),"false");
   assert.ok(await more.evaluate(el=>document.activeElement===el));
   await more.click();
  }
  await focus.click();assert.equal(await focus.getAttribute("aria-pressed"),"false");
  await toolbar.getByRole("button",{name:"Effects on",exact:true}).click();
  await toolbar.getByRole("button",{name:"Effects off",exact:true}).waitFor();
  await toolbar.getByRole("button",{name:"Effects off",exact:true}).click();
  if(width<1080){await p.keyboard.press("Escape");assert.equal(await more.getAttribute("aria-expanded"),"false")}
  await auto.click();await p.getByRole("region",{name:"Auto Next Questions settings"}).waitFor();
  await p.getByRole("button",{name:"Off · Enable auto next"}).click();
  await p.getByLabel("Results display").selectOption("12");
  await p.getByRole("button",{name:/Auto Next Questions · 12 seconds/}).waitFor();
  await shot(p,"after-host-"+width+"-auto");
  await p.getByRole("button",{name:"On · Switch to manual"}).click();
  await p.getByRole("button",{name:"Close Auto Next settings"}).click();
  await p.getByRole("button",{name:/Start game/}).click();
  await p.getByRole("button",{name:/Reveal answers/}).waitFor();
  await p.getByRole("button",{name:"Pause",exact:true}).click();
  await p.getByRole("button",{name:"Resume",exact:true}).waitFor();
  await shot(p,"after-host-"+width+"-playing");
  const play=await toolbar.boundingBox();const stage=await p.locator(".stage-tools").boundingBox();
  assert.ok(play.height<=65);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(width<1080)await more.click();
  await toolbar.getByRole("button",{name:"Restart demo",exact:true}).click();
  await p.getByRole("button",{name:/Start game/}).waitFor();
  assert.equal(await p.locator(".host-room-toolbar").count(),1);
  assert.deepEqual(errors,[]);assert.deepEqual(ext,[]);
  console.log("PASS local Host",width,JSON.stringify({lobby,play,stage}));
  // Same actual public route used by students remains unchanged.
  await p.goto(base+"/demo/student?mode=classic");await p.getByRole("button",{name:/Start playing/}).waitFor();
  assert.equal(await p.locator(".host-room-toolbar").count(),0);assert.equal(await p.getByRole("group",{name:"Game controls",exact:true}).count(),1);
  await shot(p,"after-student-"+width+"-lobby");await ctx.close();
 }
 // A genuine host-room route with only a synthetic isolated RPC fixture. No real room/account.
 for(const [width,height] of cases){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});let phase="lobby",paused=false,student=false,autoNext=false,autoDelay=8,idx=-1;const ops=[];
  await ctx.addInitScript(()=>Object.defineProperty(Document.prototype,"fullscreenEnabled",{configurable:true,get:()=>false}));
  await ctx.route("**/*",async r=>{
   const req=r.request(),u=req.url();if(u.startsWith("http://127.0.0.1:54321")&&u.includes("/rest/v1/rpc/classroom")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(req.method()==="OPTIONS"){await r.fulfill({status:204,headers});return}
    const {op,args}=req.postDataJSON();ops.push(op);let data=true;
    if(op==="state")data={host:!student,mine:student?"p1":null,phase,idx,title:"Synthetic classroom",total:2,left:30000,q:phase==="lobby"?null:question,board,paused,countdown:0,autoNext:student?null:autoNext,autoDelay:student?null:autoDelay,autoReady:false,autoWait:null};
    if(op==="auto_settings"){autoNext=args.count!==0;if(autoNext)autoDelay=args.count}
    if(op==="advance"){phase=phase==="lobby"?"open":"reveal";idx=0}
    if(op==="pause")paused=true;
    if(op==="resume")paused=false;
    await r.fulfill({status:200,json:data,headers});return;
   }
   if(u.startsWith(base)||/^(data|blob):/.test(u))return r.continue();return r.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(30000);await p.goto(base+"/room/1000001");
  const t=p.locator(".host-room-toolbar"),more=t.getByRole("button",{name:"More host controls"});await t.waitFor();
  await p.getByText("Room 1000001",{exact:true}).waitFor();
  const invitation=p.getByRole("region",{name:"Live game invitation"});await invitation.waitFor();
  assert.match(await invitation.innerText(),/1000001/);
  for(const name of ["Copy live game PIN","Copy invite link"])assert.ok(fits(await invitation.getByRole("button",{name,exact:true}).boundingBox(),width));
  await shot(p,"actual-host-room-fixture-"+width+"-invitation");
  // Use a controlled clipboard implementation so this test never touches the OS clipboard.
  await p.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.__copied=text}}}));
  await invitation.getByRole("button",{name:"Copy live game PIN"}).click();assert.equal(await p.evaluate(()=>window.__copied),"1000001");
  await invitation.getByRole("button",{name:"Copy invite link"}).click();assert.equal(await p.evaluate(()=>window.__copied),base+"/join?code=1000001");
  await shot(p,"actual-host-room-fixture-"+width+"-copied");
  if(width<1080){await more.click();await t.getByRole("button",{name:/Automatic round focus/}).waitFor();await p.keyboard.press("Escape")}
  await p.getByRole("button",{name:/Start game/}).click();await p.getByRole("button",{name:/Reveal answers/}).waitFor();
  await p.getByRole("button",{name:"Exit projector",exact:true}).waitFor();
  await p.getByRole("button",{name:"Pause",exact:true}).click();await p.getByRole("button",{name:"Resume",exact:true}).waitFor();
  await shot(p,"actual-host-room-fixture-"+width+"-playing");
  await p.getByRole("button",{name:"Resume",exact:true}).click();await p.getByRole("button",{name:"Pause",exact:true}).waitFor();
  assert.ok(ops.includes("pause")&&ops.includes("resume")&&ops.includes("advance"));
  await p.getByRole("button",{name:"Exit projector",exact:true}).click();await p.getByRole("button",{name:"Fullscreen",exact:true}).waitFor();
  student=true;await p.goto(base+"/room/1000001?student=1");await p.evaluate(()=>sessionStorage.setItem("seat:1000001","fake-only"));await p.reload();await p.getByText("Synthetic classroom",{exact:true}).waitFor();
  assert.equal(await p.locator(".host-room-toolbar").count(),0);
  console.log("PASS host route + player separation",width);await ctx.close();
 }
}finally{await browser.close()}
