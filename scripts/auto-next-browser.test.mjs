import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const base="http://127.0.0.1:3000", mock="http://127.0.0.1:54321";
await fs.mkdir("auto-next-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const board=[{id:"p1",name:"Sample learner",score:1000,previous:0,answered:true,look:{characterId:"fox",color:"red",item:"none"},streak:1,last:{value:["a"],points:1000,ms:200,correct:true,streak:1}}];
const question={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury"},{id:"b",text:"Venus"}],seconds:30,points:1000,note:"Mercury is closest."};
for(const width of [375,1440]){
 const context=await browser.newContext({viewport:{width,height:880},reducedMotion:"reduce"});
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
  await page.getByRole("button",{name:"Off · Enable auto next"}).waitFor();
  await page.screenshot({path:`auto-next-preview/${width}-manual-default.png`,fullPage:true});
  await page.getByRole("button",{name:"Off · Enable auto next"}).click();
  await page.getByRole("button",{name:"On · Switch to manual"}).waitFor();
  const settings=page.locator(".auto-next-settings");await settings.locator(".auto-next-field select").waitFor();
  // Measure the resting layout, not the intentionally lifted :hover button.
  await page.mouse.move(0,0);await page.waitForFunction(()=>{const b=document.querySelector(".auto-next-field > button");return b&&!b.matches(":hover")&&["none","0px","0px 0px","0px 0px 0px"].includes(getComputedStyle(b).translate);});
  const geometry=await settings.evaluate(el=>{const box=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}};const fields=[...el.querySelectorAll(".auto-next-field")];return fields.map(f=>({label:box(f.firstElementChild),control:box(f.lastElementChild)}));});
  console.log("Auto Next alignment geometry",width,JSON.stringify(geometry));
  await settings.screenshot({path:`auto-next-preview/${width}-aligned-controls.png`});
  assert.equal(geometry.length,2);assert.ok(geometry.every(f=>f.label.b<f.control.y),"each label above its own control");
  assert.ok(Math.abs(geometry[0].control.h-geometry[1].control.h)<1,"equal control heights");
  if(width===1440){assert.ok(Math.abs(geometry[0].control.y-geometry[1].control.y)<1,"desktop control baselines match");assert.ok(Math.abs(geometry[0].label.y-geometry[1].label.y)<1,"desktop labels align");assert.ok(geometry[1].control.x>geometry[0].control.x+geometry[0].control.w);}
  else{assert.ok(Math.abs(geometry[0].control.x-geometry[1].control.x)<1);assert.ok(geometry[1].label.y>geometry[0].control.b,"mobile fields are stacked with spacing");}
  console.log("Auto Next aligned controls verified",width);
  await page.getByLabel("Results display").selectOption("12");
  await page.waitForFunction(()=>[...document.querySelectorAll("select")].some(s=>s.value==="12"));
  await page.getByRole("button",{name:"Automatic round focus on"}).click();await page.getByRole("button",{name:"Start game"}).click();
  await page.getByRole("button",{name:"Reveal answers"}).waitFor();
  autoReady=true;
  await page.getByText(/Results reading time/).waitFor();
  assert.equal(autoTicks,1);
  await page.screenshot({path:`auto-next-preview/${width}-result-delay.png`,fullPage:true});
  await page.getByRole("button",{name:"On · Switch to manual"}).click();
  await page.getByRole("button",{name:"Off · Enable auto next"}).waitFor();
  assert.equal(autoTicks,1);
  student=true;
  await page.goto(base+"/room/1000001?student=1");
  await page.evaluate(()=>sessionStorage.setItem("seat:1000001","fake-only"));
  await page.reload();
  await page.getByText("Synthetic Auto Next").waitFor();
  assert.equal(await page.getByRole("button",{name:/Enable auto next/}).count(),0);
 }finally{await context.close()}
}
await browser.close();
console.log("Browser preview passed: manual default, toggle, custom delay, automatic reveal, manual switch, student hidden controls.");
