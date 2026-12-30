import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
import server,{cookieValue,ownerId,quizId} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",code="1234567",seat="22222222-2222-4222-8222-222222222222",link="11111111-1111-4111-8111-111111111111";
const browser=await chromium.launch({headless:true,executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-dev-shm-usage","--disable-webgl","--disable-gpu"]});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(54321,"127.0.0.1",resolve)});
await mkdir("connection-review",{recursive:true});
let checks=0;const okay=(v)=>{assert(v);checks++},equ=(a,b)=>{assert.deepEqual(a,b);checks++};
const q={kind:"Multiple choice",text:"Fixture: What falls from clouds?",options:[{id:"a",text:"Rain",match:""},{id:"b",text:"Sand",match:""}],key:[],note:"",seconds:30,points:1000};
const board=[{id:seat,name:"Fixture player one",score:0,previous:0,streak:0,answered:false,look:{characterId:"fox",color:"blue",item:"none"}},{id:"33333333-3333-4333-8333-333333333333",name:"Fixture player two",score:0,previous:0,streak:0,answered:false,look:{characterId:"panda",color:"blue",item:"none"}}];
const cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Content-Type":"application/json"};
async function fixture(width,{teacher=false,student=false,linked=false,home=false,phase="lobby",acceptedLost=false}={}){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  if(teacher||linked)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  if(student||linked||home)await ctx.addInitScript(({student,linked,home,ownerId,code,link})=>{
    if(linked){sessionStorage.setItem("quiz.seat-owner:"+code,ownerId);sessionStorage.setItem("quiz.linked-room.v1:"+code,JSON.stringify({value:{linkId:link},expires:Date.now()+7200000}));}
    else if(student)sessionStorage.setItem("seat:"+code,"synthetic-pin-token");
    if(home)sessionStorage.setItem("quiz.active-room.v1",JSON.stringify({value:code,expires:Date.now()+7200000}));
    localStorage.setItem("cq-data-saver-v1","on");
  },{student,linked,home,ownerId,code,link});
  let writing=false,overlaps=0;
  let currentPhase=phase,added=false,accepted=false,answers=0,denyNetwork=false;
  const calls=[];const state=()=>({title:"Synthetic connection review",total:2,phase:currentPhase,idx:currentPhase==="lobby"?-1:0,left:currentPhase==="lobby"?0:added?39000:29000,q:currentPhase==="lobby"?null:q,mine:teacher?null:seat,host:teacher,paused:false,countdown:0,board:board.map(p=>({...p,answered:p.id===seat&&accepted})),teamCount:0,racing:false,guest:false,autoNext:false,roundExtraMs:added?10000:0,...(teacher?{enrolled:4,connectionRecent:{[seat]:true,[board[1].id]:false},extraTimeUsed:added}:{})});
  await ctx.route("**/*",async r=>{
    const req=r.request(),url=req.url();
    if(url.startsWith(mock+"/rest/v1/rpc/")){
      if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
      const {op,args}=req.postDataJSON()||{};const api=url.split("/").at(-1);
      calls.push({api,op,args});let result;
      if(api==="classroom"||api==="quest_linked_room"){
        if(denyNetwork)return r.abort("failed");
        if(op==="state"){if(writing)overlaps++;result=state();}
        else if(op==="add_time"){if(!teacher)throw Error("unexpected learner add time");added=true;result=true;}
        else if(op==="answer"){answers++;if(answers===1){
          if(process.env.POLL_REVIEW){
            writing=true;
            await new Promise(resolve=>setTimeout(resolve,1800));
            writing=false;
          }accepted=acceptedLost;return r.abort("failed");}accepted=true;result=true;}
        else if(op==="host")result="7654321";
        else result=true;
      }else if(api==="quest_access")result=[];
      else if(api==="quest_student_identity")result={classes:[]};
      else if(api==="room_tv_link")result=null;
      else result=null;
      return r.fulfill({status:200,headers:cors,body:JSON.stringify(result)});
    }
    if(req.method()==="GET"&&url.startsWith(mock+"/rest/v1/desk_games?")){
      const value=new URL(url).searchParams.get("code");
      if(value?.startsWith("eq.")){const response=await r.fetch(),rows=await response.json();return r.fulfill({response,json:rows.filter(x=>x.code===value.slice(3))});}
    }
    if(url.startsWith(base)||url.startsWith(mock)||url.startsWith("data:")||url.startsWith("blob:"))return r.continue();
    return r.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);
  return {ctx,page,calls,overlaps:()=>overlaps,setPhase:p=>currentPhase=p,setOffline:value=>denyNetwork=value};
}
try{
 if(!process.env.CONNECTION_REVIEW_LANE||process.env.CONNECTION_REVIEW_LANE==="host")for(const width of [320,390,768,1366]){
  const f=await fixture(width,{teacher:true});
  await f.page.goto(base+"/room/"+code,{waitUntil:"domcontentloaded"});
  await f.page.getByText("4 enrolled",{exact:false}).waitFor();checks++;
  await f.page.getByText("Classroom attendance",{exact:true}).click();
  await f.page.getByText("No recent signal",{exact:true}).waitFor();checks++;
  okay(await f.page.getByText("2 waiting to join",{exact:false}).isVisible());
  okay(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await f.page.screenshot({path:"connection-review/lobby-"+width+".png",fullPage:true});
  f.setPhase("open");
  const add=f.page.getByRole("button",{name:"+10s · Add Time",exact:true});
  await add.waitFor();await add.click();checks++;
  await f.page.getByRole("button",{name:"Time added",exact:true}).waitFor();checks++;
  okay(await f.page.getByRole("button",{name:"Time added",exact:true}).isDisabled());
  equ(f.calls.filter(x=>x.op==="add_time").length,1);
  await f.page.screenshot({path:"connection-review/add-time-"+width+".png",fullPage:true});
  await f.ctx.close();
 }
 if(!process.env.CONNECTION_REVIEW_LANE||process.env.CONNECTION_REVIEW_LANE==="student")for(const [width,acceptedLost] of [[390,true],[320,false]]){
  const f=await fixture(width,{student:true,phase:"open",acceptedLost});
  await f.page.goto(base+"/room/"+code+"?student=1",{waitUntil:"domcontentloaded"});
  await f.page.getByText("Fixture: What falls from clouds?",{exact:true}).waitFor();checks++;
  okay(await f.page.getByRole("button",{name:"Data Saver on",exact:true}).isVisible());
  okay(await f.page.getByRole("button",{name:"Data Saver on",exact:true}).getAttribute("aria-pressed")==="true");
  equ(await f.page.getByText("Classroom attendance",{exact:true}).count(),0);
  equ(await f.page.getByRole("button",{name:"+10s · Add Time",exact:true}).count(),0);
  if(!acceptedLost){await f.ctx.setOffline(true);await f.page.getByText(/Reconnecting… Keep this tab open/).waitFor();checks++;await f.ctx.setOffline(false);await f.page.getByText(/Reconnecting… Keep this tab open/).waitFor({state:"hidden"});checks++;}
  await f.page.getByText("Rain",{exact:true}).click();
  await f.page.getByRole("button",{name:"Submit answer",exact:true}).click();
  await f.page.getByText(/Answer saved · Locked in/).waitFor();checks++;
  const writes=f.calls.filter(x=>x.op==="answer");
  if(process.env.POLL_REVIEW){
    console.log(JSON.stringify({width,acceptedLost,overlaps:f.overlaps(),writes:writes.length}));
    if(process.env.POLL_REVIEW==="candidate")equ(f.overlaps(),0);
  }
  equ(writes.length,acceptedLost?1:2);
  okay(writes.every(w=>w.args.idx===0&&w.args.answer[0]==="a"));
  await f.page.screenshot({path:"connection-review/student-"+width+".png",fullPage:true});
  await f.ctx.close();
 }
 if(!process.env.CONNECTION_REVIEW_LANE||process.env.CONNECTION_REVIEW_LANE==="linked"){
 const f=await fixture(390,{linked:true,home:true,student:true});
 await f.page.goto(base+"/",{waitUntil:"domcontentloaded"});
 await f.page.getByRole("link",{name:"Continue playing →",exact:true}).waitFor();checks++;
 okay(f.calls.some(c=>c.api==="quest_linked_room"&&c.op==="state"&&c.args.linkId===link&&!c.args.token));
 await f.page.screenshot({path:"connection-review/linked-continue-390.png",fullPage:true});
 await f.ctx.close();}
 if(!process.env.CONNECTION_REVIEW_LANE||process.env.CONNECTION_REVIEW_LANE==="rematch"){
 const r=await fixture(390,{teacher:true});
 await r.page.goto(base+"/classroom?tab=history&report=0000003",{waitUntil:"domcontentloaded"});
 const rematch=r.page.getByRole("button",{name:"Rematch · Play latest version",exact:true});
 await rematch.waitFor();checks++;
 const selectedClass=r.page.locator(".report-toolbar select");
 await selectedClass.waitFor();
 await r.page.waitForFunction(()=>document.querySelector(".report-toolbar select")?.value==="00000000-0000-4000-8000-000000000004");
 equ(await selectedClass.inputValue(),"00000000-0000-4000-8000-000000000004");
 await r.page.screenshot({path:"connection-review/rematch-390.png",fullPage:true});
 await rematch.click();await r.page.waitForURL("**/room/7654321");checks++;
 const launch=r.calls.find(x=>x.op==="host");okay(launch?.args.classId==="00000000-0000-4000-8000-000000000004"&&launch?.args.quiz.id===quizId);
 await r.ctx.close();}
 console.log("PASS",checks,"browser checks: teacher status/Add Time across four widths, PIN lost/unsubmitted response, linked Continue Playing, class rematch.");
}catch(e){console.error(e.message);process.exitCode=1}finally{await browser.close();await new Promise(r=>server.close(r))}
