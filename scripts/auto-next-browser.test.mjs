import {clickHostSecondary} from "./host-control-helpers.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000", mock="http://127.0.0.1:54321";
await fs.mkdir("auto-next-preview",{recursive:true});
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox"]});
const board=[{id:"p1",name:"Sample learner",score:1000,previous:0,answered:true,look:{characterId:"fox",color:"red",item:"none"},streak:1,last:{value:["a"],points:1000,ms:200,correct:true,streak:1}}];
const question={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000,note:"Mercury is closest."};
for(const width of [320,390,768,1440]){
 const context=await browser.newContext({viewport:{width,height:880},reducedMotion:"reduce",...(width===1440&&!process.env.QUIZ_SKIP_VIDEO?{recordVideo:{dir:"auto-next-preview",size:{width,height:880}}}:{})});
 const fullscreenCase=width===320?"unsupported":width===390?"denied":"native";
 await context.addInitScript(mode=>{
  window.__fullRequests=[];
  const original=Element.prototype.requestFullscreen;
  if(mode==="unsupported")Object.defineProperty(Document.prototype,"fullscreenEnabled",{configurable:true,get:()=>false});
  Element.prototype.requestFullscreen=function(...args){
   window.__fullRequests.push({active:navigator.userActivation.isActive});
   if(mode==="denied")return Promise.reject(new DOMException("Synthetic browser permission denial","NotAllowedError"));
   return original.apply(this,args);
  };
 },fullscreenCase);
 let phase="lobby",idx=-1,autoNext=false,autoDelay=8,autoReady=false,autoWait=8,paused=false,student=false,autoTicks=0;
 await context.route("**/*",async route=>{
  const r=route.request(),url=r.url();
  if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    if(r.method()==="OPTIONS"){await route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"}});return;}
    const {op,args}=r.postDataJSON();
    let data=true;
    if(op==="state")data={host:!student,mine:student?"p1":null,phase,idx,title:"Synthetic Auto Next",total:2,left:30000,q:phase==="lobby"?null:question,board,paused,countdown:0,autoNext:student?null:autoNext,autoDelay:student?null:autoDelay,autoReady:!student&&autoReady,autoWait:phase==="reveal"?autoWait:null};
    if(op==="auto_settings"){autoNext=args.count!==0;if(autoNext)autoDelay=args.count;}
    if(op==="advance"){if(phase==="lobby"){phase="open";idx=0}else if(phase==="open"){phase="reveal"}else{phase="open";idx++}}
    if(op==="auto_tick"){assert.equal(student,false);autoTicks++;autoReady=false;if(phase==="open")phase="reveal";else{phase="open";idx++;}}
    await route.fulfill({status:200,json:data,headers:{"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*"}});return;
  }
  if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
 });
 const page=await context.newPage();
 try{
  await page.goto(base+"/room/1000001");
  const trigger=page.getByRole("button",{name:"Auto Next Questions · Manual",exact:true});
  await trigger.waitFor();
  assert.equal(await trigger.getAttribute("aria-expanded"),"false");
  assert.equal(await page.locator(".room-header .host-auto-next-trigger").count(),1);
  assert.equal(await page.locator(".show-room > .auto-next-settings").count(),0,"no oversized page settings card");
  assert.equal(await page.getByRole("button",{name:"Off · Enable auto next"}).count(),0);
  await page.screenshot({path:"auto-next-preview/"+width+"-header-default.png",fullPage:false});if(width===1440)await page.waitForTimeout(900);
  await trigger.focus();await trigger.press("Enter");
  await page.getByRole("button",{name:"Off · Enable auto next"}).waitFor();
  await page.keyboard.press("Escape");assert.equal(await trigger.getAttribute("aria-expanded"),"false");
  assert(await trigger.evaluate(el=>document.activeElement===el));
  await trigger.click();await page.getByRole("button",{name:"Off · Enable auto next"}).click();
  await page.getByRole("button",{name:"On · Switch to manual"}).waitFor();
  const settings=page.locator(".host-auto-next-panel:not([hidden])");await settings.locator(".auto-next-field select").waitFor();
  // Measure the resting layout, not the intentionally lifted :hover button.
  await page.mouse.move(0,0);await page.waitForFunction(()=>{const b=document.querySelector(".auto-next-field > button");return b&&!b.matches(":hover")&&["none","0px","0px 0px","0px 0px 0px"].includes(getComputedStyle(b).translate);});
  const geometry=await settings.evaluate(el=>{const box=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,right:r.right}};return {panel:box(el),status:box(el.querySelector("small")),vw:innerWidth,fields:[...el.querySelectorAll(".auto-next-field")].map(f=>({label:box(f.firstElementChild),control:box(f.lastElementChild)}))}});
  console.log("Compact header popover geometry",width,JSON.stringify(geometry));
  await settings.screenshot({path:"auto-next-preview/"+width+"-popover.png"});
  await page.screenshot({path:"auto-next-preview/"+width+"-header-open.png",fullPage:false});if(width===1440)await page.waitForTimeout(1300);
  assert(geometry.panel.x>=-1&&geometry.panel.right<=geometry.vw+1,"popover fits viewport");
  assert.equal(geometry.fields.length,2);assert(geometry.fields.every(f=>f.label.b<f.control.y&&f.control.h>=44));
  assert(Math.abs(geometry.fields[0].control.h-geometry.fields[1].control.h)<1);
  assert(Math.abs(geometry.fields[0].control.x-geometry.fields[1].control.x)<1);
  assert(geometry.fields[1].label.y>geometry.fields[0].control.b,"compact fields stack with spacing");
  assert(geometry.status.y-geometry.fields[1].control.b<=20,"no excess blank gap below delay select");
  await page.getByLabel("Results display").selectOption("12");
  const enabledTrigger=page.getByRole("button",{name:"Auto Next Questions · 12 seconds",exact:true});await enabledTrigger.waitFor();
  assert.equal(await page.getByLabel("Results display").inputValue(),"12");
  await page.getByText("Synthetic Auto Next",{exact:true}).click();
  assert.equal(await enabledTrigger.getAttribute("aria-expanded"),"false","outside click closes settings");
  await clickHostSecondary(page,"Automatic round focus on");
  await page.getByRole("button",{name:/Start game/}).click();
  await page.getByRole("button",{name:"Reveal answers"}).waitFor();
  if(fullscreenCase==="native"){
   await page.getByRole("button",{name:"Exit fullscreen",exact:true}).waitFor({timeout:15000});
   assert(await page.evaluate(()=>!!document.fullscreenElement),"actual native browser fullscreen entered");
   assert.deepEqual(await page.evaluate(()=>window.__fullRequests),[{active:true}]);
  }else{
   await page.getByRole("button",{name:"Exit projector",exact:true}).waitFor({timeout:15000});
   assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
   await page.getByText("Browser fullscreen unavailable. Game continues in projector layout.",{exact:true}).waitFor();
   assert.deepEqual(await page.evaluate(()=>window.__fullRequests),fullscreenCase==="unsupported"?[]:[{active:true}]);
  }
  assert.equal(await page.locator(".show-room.projector").count(),1);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no horizontal overflow after Start");
  await page.screenshot({path:"auto-next-preview/"+width+"-start-"+fullscreenCase+".png",fullPage:false});if(width===1440)await page.waitForTimeout(1300);
  // Automatic progression and review policy remain unchanged.
  autoReady=true;
  await page.getByText("Review before continuing",{exact:true}).waitFor();
  assert.equal(autoTicks,1);
  await enabledTrigger.click();await page.getByText(/Results reading time/).waitFor();
  await page.screenshot({path:"auto-next-preview/"+width+"-result-delay.png",fullPage:false});if(width===1440)await page.waitForTimeout(1000);
  await page.getByRole("button",{name:"On · Switch to manual"}).click();
  await page.getByRole("button",{name:"Off · Enable auto next"}).waitFor();
  assert.equal(autoTicks,1);
  await page.getByRole("button",{name:"Close Auto Next settings"}).click();
  await page.getByRole("button",{name:fullscreenCase==="native"?"Exit fullscreen":"Exit projector",exact:true}).click();
  await page.getByRole("button",{name:"Fullscreen",exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
  assert.equal(await page.locator(".show-room.projector").count(),0);
  student=true;
  await page.goto(base+"/room/1000001?student=1");
  await page.evaluate(()=>sessionStorage.setItem("seat:1000001","fake-only"));
  await page.reload();
  await page.getByText("Synthetic Auto Next").waitFor();
  assert.equal(await page.getByRole("button",{name:/Auto Next Questions/}).count(),0);
  assert.equal(await page.getByRole("button",{name:/^(Fullscreen|Exit fullscreen|Exit projector)$/}).count(),0);
  assert.deepEqual(await page.evaluate(()=>window.__fullRequests),[]);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:"auto-next-preview/"+width+"-student-no-host-controls.png",fullPage:false});
  console.log("Verified compact header and Start fullscreen",width,fullscreenCase);
 }finally{const video=page.video();await context.close();if(video)await fs.rename(await video.path(),"auto-next-preview/host-controls-actual.webm")}
}
await browser.close();
console.log("Browser preview passed: compact navigation, keyboard Escape/focus, mode/delay, native fullscreen on Start, denial/unsupported fallback, automatic reveal, manual switch, student hidden controls.");
