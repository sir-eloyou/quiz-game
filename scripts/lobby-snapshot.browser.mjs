import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import server,{cookieValue,ownerId} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",code="1234567",link="11111111-1111-4111-8111-111111111111";
const browser=await chromium.launch({headless:true,executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-dev-shm-usage","--disable-webgl","--disable-gpu"]});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(54321,"127.0.0.1",resolve)});
await mkdir("lobby-preview",{recursive:true});
const hash=o=>createHash("sha256").update(JSON.stringify(o)).digest("hex");
const seat="22222222-2222-4222-8222-222222222222",cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Content-Type":"application/json"};
const question={kind:"Multiple choice",text:"Synthetic: Which is a fruit?",options:[{id:"a",text:"Apple"},{id:"b",text:"Rock"}],seconds:30,points:1000,note:""};
let checks=0;const ok=v=>{assert.ok(v);checks++;};
try{
 for(const [width,linked] of [[390,true],[768,false],[1366,false]]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  if(linked)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  await ctx.addInitScript(({linked,code,ownerId,link})=>{
    if(linked){sessionStorage.setItem("quiz.seat-owner:"+code,ownerId);sessionStorage.setItem("quiz.linked-room.v1:"+code,JSON.stringify({value:{linkId:link},expires:Date.now()+7200000}));}
    else sessionStorage.setItem("seat:"+code,"synthetic-pin-token");
    localStorage.setItem("cq-data-saver-v1","on");
  },{linked,code,ownerId,link});
  let phase="lobby",count=199,hero="fox",calls=[],wire=[];
  const getState=()=>({title:"Synthetic lobby performance",total:1,mine:seat,host:false,phase,idx:phase==="lobby"?-1:0,left:phase==="lobby"?0:29000,q:phase==="lobby"?null:question,board:Array.from({length:count},(_,i)=>({id:i===0?seat:"player-"+i,name:i===0?"My synthetic seat":"Fixture player "+(i+1),score:0,previous:0,streak:0,answered:false,look:{characterId:i===0?hero:"panda",color:"blue",item:"none"}})),teamCount:0,guest:false,paused:false,countdown:0,racing:false,autoNext:false});
  await ctx.route("**/*",async r=>{
    const req=r.request(),url=req.url();
    if(url.startsWith(mock+"/rest/v1/rpc/")){
      if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
      const {op,args}=req.postDataJSON()||{},api=url.split("/").at(-1);
      if((api==="classroom"||api==="quest_linked_room")&&op==="state"){
        if(linked){assert.equal(args.linkId,link);assert.ok(!args.token)}else assert.equal(args.token,"synthetic-pin-token");
        calls.push(args);
        let result=getState();
        if(phase==="lobby"){
          const lobbyVersion=hash(result),lobbyBoardVersion=hash(result.board);
          const known=args.lobbySnapshot;
          if(known?.version===lobbyVersion&&known?.boardVersion===lobbyBoardVersion)result={phase,lobbyUnchanged:true,lobbyVersion,lobbyBoardVersion};
          else{
            result={...result,lobbyVersion,lobbyBoardVersion};
            if(known?.boardVersion===lobbyBoardVersion){delete result.board;result.lobbyBoardUnchanged=true}
            else if(known){const columns=Object.keys(result.board[0]);result.lobbyBoardRows=result.board.map(row=>columns.map(k=>row[k]));result.lobbyBoardColumns=columns;delete result.board;}
          }
        }
        wire.push({phase,unchanged:!!result.lobbyUnchanged,packed:!!result.lobbyBoardRows,bytes:JSON.stringify(result).length});
        return r.fulfill({status:200,headers:cors,json:result});
      }
      return r.fulfill({status:200,headers:cors,json:api==="quest_student_identity"?{classes:[]}:null});
    }
    if(url.startsWith(base)||url.startsWith(mock)||url.startsWith("data:")||url.startsWith("blob:"))return r.continue();return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(60000);const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.goto(base+"/room/"+code+"?student=1",{waitUntil:"domcontentloaded"});
  await page.getByText("199 joined · 1 questions",{exact:false}).waitFor();
  assert.equal(await page.locator(".seat-grid > div").count(),199);checks++;
  await page.waitForFunction(()=>document.querySelector(".seat-grid")?.children.length===199);
  await page.waitForTimeout(3000);ok(wire.some(x=>x.unchanged));ok(calls.some(x=>x.lobbySnapshot));
  count=200;hero="cat";
  await page.getByText("200 joined · 1 questions",{exact:false}).waitFor();
  assert.equal(await page.locator(".seat-grid > div").count(),200);checks++;ok(wire.some(x=>x.packed));
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:"lobby-preview/player-"+width+".png"});
  await ctx.setOffline(true);await page.getByText(/Reconnecting… Keep this tab open/).waitFor();
  let after=calls.length;await ctx.setOffline(false);
  await page.getByText(/Reconnecting… Keep this tab open/).waitFor({state:"hidden"});
  ok(calls.slice(after).some(x=>!x.lobbySnapshot));
  phase="open";await page.getByText(question.text,{exact:true}).waitFor();
  await page.getByText("Apple",{exact:true}).waitFor();ok(wire.some(x=>x.phase==="open"&&!x.unchanged&&!x.packed));ok(!errors.length);
  await page.screenshot({path:"lobby-preview/question-"+width+".png"});
  await ctx.close();console.log("PASS",width,linked?"linked":"manual",wire.map(x=>[x.phase,x.unchanged,x.packed,x.bytes]));
 }
 console.log("PASS",checks,"browser checks: 199→200 roster, unchanged/packed responses, exact seat, offline full refresh, question transition, mobile/tablet/desktop.");
}finally{await browser.close();await new Promise(r=>server.close(r))}
