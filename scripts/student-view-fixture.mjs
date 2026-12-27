import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const base="http://127.0.0.1:3000", mock="http://127.0.0.1:54321", code="1000001";
await fs.mkdir("student-view-evidence",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const question={kind:"Multiple choice",text:"Which planet is closest to the Sun?",key:["a"],options:[{id:"a",text:"Mercury",match:""},{id:"b",text:"Venus",match:""},{id:"c",text:"Mars",match:""},{id:"d",text:"Earth",match:""}],seconds:30,points:1000,note:"Mercury travels closest to the Sun."};
const report=[];
try{
 for(const mode of ["classic","racing","boss","tug"]){
  const ctx=await browser.newContext({viewport:{width:375,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
  const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"};
  let phase="lobby",submitted=false,answers=0,stateCalls=0;
  const students=[["p1","Sample learner","ot-ruth","blue",0],["p2","Sample friend A","nt-peter","red",1],["p3","Sample friend B","ot-deborah","purple",0]];
  const board=()=>students.map(([id,name,characterId,color,team],i)=>{
   const revealed=phase==="reveal"||phase==="finished";
   const ok=i<2;
   return {id,name,look:{characterId,color,item:"none"},team:mode==="tug"?team:null,score:revealed?(i===0?1000:i===1?850:100):0,previous:0,answered:revealed||(i===0&&submitted),streak:revealed&&ok?1:0,hits:revealed&&ok?1:0,last:revealed?{value:[ok?"a":"c"],points:i===0?1000:i===1?850:100,ms:800+i*230,correct:ok,streak:ok?1:0}:undefined};
  });
  await ctx.addInitScript(({code})=>sessionStorage.setItem("seat:"+code,"fixture-seat-only"),{code});
  await ctx.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(mock)&&url.includes("/rest/v1/rpc/classroom")){
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return;}
    const {op,args}=req.postDataJSON();
    assert.equal(args.code,code);assert.equal(args.token,"fixture-seat-only");
    if(op==="state"){
     stateCalls++;
     const publicQuestion=phase==="lobby"?null:phase==="open"?{...question,key:[],note:""}:question;
     await route.fulfill({status:200,headers,json:{host:false,mine:"p1",phase,idx:phase==="lobby"?-1:0,title:"Synthetic classroom · "+mode,total:1,left:27000,q:publicQuestion,board:board(),paused:false,countdown:0,profile:null,racing:mode==="racing",arena:["boss","tug"].includes(mode)?mode:null,gradedTotal:1,teamCount:mode==="tug"?2:0,powers:{},distance:1000,autoNext:null,autoDelay:null,autoReady:false,autoWait:null}});return;
    }
    if(op==="answer"){
     assert.equal(args.idx,0);assert.deepEqual(args.answer,["a"]);assert.equal(phase,"open");assert.equal(submitted,false);
     submitted=true;answers++;await route.fulfill({status:200,headers,json:true});return;
    }
    throw Error("Unexpected student RPC "+op+"; no real backend");
   }
   if(url.startsWith(base)||/^(data:|blob:)/.test(url))return route.continue();
   return route.abort();
  });
  const page=await ctx.newPage();
  const snap=async(stage)=>{await page.waitForTimeout(500);await page.screenshot({path:"student-view-evidence/"+mode+"-"+stage+".png",fullPage:true})};
  try{
   await page.goto(base+"/room/"+code+"?student=1");
   await page.locator(".picker-stage").waitFor({timeout:20000});
   if(mode==="classic")await snap("01-lobby");
   await page.locator(".seat-grid").waitFor({timeout:10000});
   assert.match(await page.locator(".seat-grid").innerText(),/Sample learner/);
   assert.equal(await page.getByRole("button",{name:/Start game|Enable auto next|Cinematic ranks|Reveal answers|Show podium/}).count(),0,"host controls leaked into student view");
   phase="open";
   await page.getByRole("group",{name:"Answer choices"}).waitFor({timeout:15000});
   assert.equal(await page.getByRole("button",{name:"Submit answer"}).isDisabled(),true);
   await snap("02-question");
   await page.getByRole("group",{name:"Answer choices"}).getByRole("button",{name:"Mercury",exact:true}).click();
   assert.equal(await page.getByRole("button",{name:"Submit answer"}).isDisabled(),false);
   if(mode==="classic")await snap("03-selected-draft");
   await page.getByRole("button",{name:"Submit answer"}).click();
   await page.getByText(/Answer saved.*Waiting for the host/).waitFor({timeout:15000});
   assert.equal(answers,1);
   if(mode==="classic")await snap("04-submitted-waiting");
   phase="reveal";
   await page.getByRole("heading",{name:"Correct! +1000",exact:true}).waitFor({timeout:15000});
   await page.getByText(/Mercury.*#1.*1000 points.*1 streak/).waitFor();
   assert.equal(await page.getByRole("button",{name:/Next question|Show podium|Reveal answers/}).count(),0);
   await snap("05-personal-reveal");
   phase="finished";
   await page.getByText("You finished #1 · 1000 points",{exact:true}).waitFor({timeout:15000});
   await snap("06-personal-final");
   report.push({mode,source:"4aa6496ec7a6bd3dd98b9cf20677971cf91df693",route:"/room/[code]?student=1",visual:"actual built student React route, isolated synthetic RPC only",answers,stateCalls,hostControlsAbsent:true});
   console.log("PASS synthetic student view",mode,JSON.stringify(report.at(-1)));
  }catch(error){
   await page.screenshot({path:"student-view-evidence/"+mode+"-diagnostic-"+phase+".png",fullPage:true});
   console.log("Visible synthetic page",await page.locator("body").innerText());throw error;
  }finally{await ctx.close();}
 }
}finally{await fs.writeFile("student-view-evidence/report.json",JSON.stringify(report,null,2));await browser.close();}
