import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const browser=await chromium.launch({headless:true,executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl","--disable-gpu","--disable-dev-shm-usage"]});
const output=process.env.MATCH_TOOLBAR_OUTPUT||"match-player-toolbar-preview";
await mkdir(output,{recursive:true});
async function preview(page,width,name){
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 if(width>1000)await page.locator("main.desk.duel > section.sheet").screenshot({path:output+"/"+name+".png"});
 else await page.screenshot({path:output+"/"+name+".png"});
}
let checks=0;
const okay=(value,message)=>{assert.ok(value,message);checks++;},eq=(a,b)=>{assert.deepEqual(a,b);checks++;};
const title="Synthetic lesson · Matthew 2 & Luke 2 · January 4–10",question={kind:"Multiple choice",text:"Synthetic question: Which is a fruit?",seconds:30,options:[{id:"a",text:"Apple"},{id:"b",text:"Rock"}]};
const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
function controls(page){return page.getByRole("group",{name:"Player game controls"});}
async function state(page,data,music,effects){
 const block=controls(page);
 for(const [label,value] of [["Data Saver",data],["Music",music],["Effects",effects]]){
  const control=block.getByRole("button",{name:label+" "+(value?"on":"off"),exact:true});
  await control.waitFor();eq(await control.getAttribute("aria-pressed"),String(value));eq(await control.locator(".match-control-status").textContent(),value?"On":"Off");
 }
 eq(await block.getByRole("link",{name:"Quiz library",exact:true}).getAttribute("href"),"/library");
}
async function fit(page,width){
 const block=controls(page),rect=await block.evaluate(root=>{
  const box=root.getBoundingClientRect();
  return {width:box.width,scroll:root.scrollWidth,client:root.clientWidth,children:[...root.children].map(e=>{const r=e.getBoundingClientRect(),label=e.querySelector(".match-control-label"),lr=label.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,scroll:e.scrollWidth,client:e.clientWidth,labelLeft:lr.left,labelRight:lr.right}})};
 });
 eq(rect.children.length,4);okay(rect.scroll<=rect.client+1,"toolbar overflows");
 for(const [i,c] of rect.children.entries()){okay(c.w>=44&&c.h>=44,"touch target smaller than 44px");okay(c.scroll<=c.client+1,"control overflows");okay(c.labelLeft>=c.x-1&&c.labelRight<=c.right+1,"label clipped");if(i>0)okay(rect.children[i-1].right<=c.x+1||Math.abs(c.y-rect.children[i-1].y)>3,"control overlap");}
 eq(new Set(rect.children.map(c=>Math.round(c.y))).size,width<300?2:1);
 okay(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"page overflows");
 const status=await page.locator(".match-player-head > small").boundingBox(),tb=await block.boundingBox();
 if(width<=620)okay(status.y+status.height<=tb.y,"status and toolbar should stack cleanly");
 else okay(status.x+status.width<=tb.x,"desktop status should sit beside toolbar");
 return rect.children.map(c=>[Math.round(c.w),Math.round(c.h)]);
}
try{
 for(const [width,group] of [[320,true],[360,true],[390,true],[768,true],[1366,true],[320,false],[390,false],[768,false],[1366,false]]){
  const context=await browser.newContext({viewport:{width,height:width>1000?900:844},reducedMotion:"reduce"});
  let phase="setup",ready=false,submitted=false,round=0,calls=[];
  await context.addInitScript(()=>{if(localStorage.getItem("cq-data-saver-v1")===null)localStorage.setItem("cq-data-saver-v1","on");if(localStorage.getItem("quiz-music")===null)localStorage.setItem("quiz-music","off");if(localStorage.getItem("quiz-sound")===null)localStorage.setItem("quiz-sound","on");});
  await context.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(mock+"/rest/v1/rpc/")){
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const {op,args}=req.postDataJSON();let result;
    if(url.endsWith("/quest_access"))result=[{code:"SYNTHETIC",title,count:2,access:"public"}];
    else if(url.endsWith("/quest_group")||url.endsWith("/quest_match")){
     assert.equal(url.endsWith("/quest_group"),group);calls.push({op,token:args.token});
     if(op==="find")phase="ready";
     if(op==="ready")ready=true;
     if(op==="answer")submitted=true;
     if(op==="leave")phase="cancelled";
     result={phase,submitted,left:phase==="ready"?46000:18000,code:"SYNTHETIC",mode:"classic",seat:0,title,round,total:2,players:[{hero:"fox",score:0,name:"Blue Comet",ready},...(group?phase==="ready"?[]:[{hero:"panda",score:0,name:"Fixture player",ready:true}]:[{hero:"panda",score:0,name:"Fixture player",ready:phase!=="ready"}])],question:phase==="open"?question:undefined};
    }else result={};
    return route.fulfill({json:result,status:200,headers});
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))return route.continue();return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(45000);const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.goto(base+"/match"+(group?"":"?group=0"),{waitUntil:"domcontentloaded"});
  await page.getByLabel("Nickname").waitFor();
  await state(page,true,false,true);await fit(page,width);
  await page.getByText(group?"Find group":"Find opponent",{exact:true}).click();
  await page.getByRole("button",{name:"I’m ready",exact:true}).click();
  await page.getByRole("button",{name:group?"Ready · Waiting for start":"Waiting for opponent",exact:true}).waitFor();
  eq(await page.getByRole("button",{name:group?"Ready · Waiting for start":"Waiting for opponent",exact:true}).isDisabled(),true);
  okay(await page.getByRole("heading",{name:title,exact:true}).isVisible());
  okay(await page.getByRole("button",{name:"Cancel",exact:true}).isVisible());
  if(group)okay(await page.getByRole("button",{name:"Play solo instead",exact:true}).isVisible());
  okay(await page.getByText(/Spectator TV · Share link/).isVisible());
  const sizes=await fit(page,width);await state(page,true,false,true);
  await preview(page,width,(group?"group":"duel")+"-"+width);
  const block=controls(page);
  await block.getByRole("button",{name:"Data Saver on",exact:true}).click();await state(page,false,false,true);
  await block.getByRole("button",{name:"Music off",exact:true}).click();await state(page,false,true,true);
  await block.getByRole("button",{name:"Effects on",exact:true}).click();await state(page,false,true,false);
  eq(await page.evaluate(()=>[localStorage.getItem("cq-data-saver-v1"),localStorage.getItem("quiz-music"),localStorage.getItem("quiz-sound")]),["off","on","off"]);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:group?"Ready · Waiting for start":"Waiting for opponent",exact:true}).waitFor();
  await state(page,false,true,false);await fit(page,width);
  phase="open";await page.getByText(question.text,{exact:true}).waitFor();await state(page,false,true,false);await fit(page,width);
  okay(await page.getByText("Round 1 / 2",{exact:true}).isVisible());
  await page.getByText("Apple",{exact:true}).click();await page.getByText("Submit answer",{exact:true}).click();await page.getByText(/Answer locked/).waitFor();
  eq(calls.filter(c=>c.op==="answer").length,1);eq(new Set(calls.map(c=>c.token)).size,1);
  if(width===390||width===1366)await preview(page,width,(group?"group":"duel")+"-open-"+width);
  eq(errors,[]);console.log("PASS",group?"group":"duel",width,JSON.stringify(sizes));
  await context.close();
 }
 console.log("PASS",checks,"player controls, layout, independent persistence, live phase transition and same-seat answer checks");
}finally{await browser.close()}
