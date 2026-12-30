import assert from "node:assert/strict";
import http from "node:http";
import {setTimeout as wait} from "node:timers/promises";
import {chromium} from "playwright";
import {setup,room,teacher,classId,quiz,students,pin,pool} from "./p1-fixture.mjs";

const base="http://127.0.0.1:3581",api="http://127.0.0.1:54888";
const run=async(actor,op,args)=>(await room(actor,op,args)).value;
const observe=process.env.OBSERVE_ADVANCE==="1";
const cases=observe?["advanceAccepted","advanceMiss","advanceAccepted","advanceMiss"]:["accepted","unaccepted","late","advanceAccepted","advanceMiss","offline","tabs"];
const tests=new Map(),errors=[];
const server=http.createServer(async(req,res)=>{
 res.setHeader("Access-Control-Allow-Origin",base);
 res.setHeader("Access-Control-Allow-Headers","*");
 res.setHeader("Access-Control-Allow-Methods","POST,OPTIONS");
 res.setHeader("Content-Type","application/json");
 if(req.method==="OPTIONS")return res.end();
 if(req.url!=="/rest/v1/rpc/classroom")return res.end("null");
 try{
  const chunks=[];for await(const part of req)chunks.push(part);
  const {op,args}=JSON.parse(Buffer.concat(chunks));
  const t=tests.get(args.code);
  assert(t && args.token===t.token && ["state","answer"].includes(op));
  if(op==="answer"){
   assert.equal(args.idx,0);
   const first=++t.writes===1;
   if(first){
    t.start=performance.now();
    res.on("close",()=>{if(!res.writableEnded)t.abort=Math.round(performance.now()-t.start)});
    if(t.kind==="late"){
     await wait(8250);
    }else if(["unaccepted","advanceMiss","offline"].includes(t.kind)){
     await wait(10000);return res.end("false");
    }
   }
   if(!first && t.kind==="late")await wait(700);
   const result=await run(null,op,args);
   if(first){
    t.commit=Math.round(performance.now()-t.start);
    await wait(10000);
   }
   return res.end(JSON.stringify(result));
  }
  if(t.blockReads){res.destroy();return}
  const v=await run(null,op,args);
  if(v.phase==="open")assert(!v.q?.key&&!v.q?.note);
  assert(v.mine&&!v.host&&v.board.every(p=>!p.token&&!p.student&&!p.answers));
  res.end(JSON.stringify(v));
 }catch(e){errors.push(e.message);res.writeHead(400);res.end('{"message":"fixture error"}')}
});
async function until(fn){
 for(let i=0;i<300;i++){if(await fn())return;await wait(50)}
 throw Error("condition timed out");
}
const browser=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox","--disable-webgl","--disable-dev-shm-usage","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
try{
 quiz.questions=[0,1].map(i=>({...quiz.questions[0],text:i?"Second question":"First question",options:[{id:"a",text:"Rain"},{id:"b",text:"Sand"}]}));
 await setup(cases.length);
 await new Promise(resolve=>server.listen(54888,"127.0.0.1",resolve));
 for(const [index,kind] of cases.entries()){
  console.log("START",kind);
  const code=await run(teacher,"host",{classId,quiz});
  const s=students[index],token=await run(null,"join",{code,student:s.student,name:s.name,pin,look:{characterId:"fox",item:"none",color:"blue"}});
  const t={kind,writes:0,token};tests.set(code,t);
  const advance=(phase,idx)=>run(teacher,"advance",{code,phase,idx});
  const balances=async()=>(await pool.query("select xp,coins from desk_pins where owner=$1 and class_id=$2 and student=$3",[teacher.uid,classId,s.student])).rows[0];
  const before=await balances();
  await advance("lobby",-1);
  const ctx=await browser.newContext({viewport:{width:index%2?320:390,height:844},reducedMotion:"reduce"});
  await ctx.addInitScript(({code,token})=>{
   sessionStorage.setItem("seat:"+code,token);localStorage.setItem("cq-data-saver-v1","on");
  },{code,token});
  await ctx.route("**/*",r=>[base,api].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  const open=async()=>{
   const p=await ctx.newPage();
   p.on("pageerror",e=>errors.push(e.message));
   p.setDefaultTimeout(16000);
   await p.goto(base+"/room/"+code+"?student=1",{waitUntil:"domcontentloaded"});
   await p.getByText("First question",{exact:true}).first().waitFor();
   return p;
  };
  const page=await open();
  const other=kind==="tabs"?await open():null;
  const submit=async(p,choice)=>{
   await p.getByText(choice,{exact:true}).first().click();
   await p.getByRole("button",{name:"Submit answer",exact:true}).click();
  };
  await submit(page,"Rain");
  await until(()=>t.start);
  if(other)await submit(other,"Sand");
  const changed=kind.startsWith("advance");
  const offset=observe&&index<2?500:6400;
  let observation;
  if(changed){
   await wait(offset);
   await advance("open",0);
   await advance("reveal",0);
   const advanced=performance.now();
   if(observe){
    // Start watching before the browser abort to include early screen changes.
    observation=page.waitForFunction(()=>Array.from(document.querySelectorAll("h2"))
      .some(el=>el.textContent.trim()==="Second question"&&el.getClientRects().length&&getComputedStyle(el).visibility==="visible"),
      null,{polling:"raf"}).then(()=>({
     offset,advanceMs:Math.round(advanced-t.start),visibleMs:Math.round(performance.now()-advanced)
    }));
   }
  }
  if(kind==="offline"){await wait(7200);t.blockReads=true}
  await until(()=>t.abort);
  assert(t.abort>=7700&&t.abort<9800,"expected real 8s browser abort");
  if(kind==="offline"){await ctx.setOffline(true);await wait(600);t.blockReads=false;await ctx.setOffline(false)}
  if(changed)await page.getByText("Second question",{exact:true}).first().waitFor();
  else await page.getByText(/Answer saved · Locked in/).first().waitFor();
  await until(()=>page.evaluate(code=>!sessionStorage.getItem("pending:"+code),code));
  if(kind==="late")await until(()=>t.commit);
  if(other)await other.getByText(/Answer saved · Locked in/).first().waitFor();
  await wait(700);
  assert.deepEqual(errors,[]);
  assert.equal(t.writes,["accepted","advanceAccepted","advanceMiss"].includes(kind)?1:2);
  if(!changed){await advance("open",0);await advance("reveal",0)}
  await assert.rejects(run(null,"answer",{code,token,idx:0,answer:["b"]}),/Round changed/);
  const players=(await pool.query("select players from desk_games where code=$1",[code])).rows[0].players;
  const hit=kind!=="advanceMiss";
  assert.equal(players.length,1);
  assert.deepEqual(Object.keys(players[0].answers),hit?["0"]:[]);
  if(hit)assert.deepEqual(players[0].answers["0"].value,["a"]);
  assert.equal(players[0].score,hit?1000:0);
  await ctx.close();
  await advance("open",1);await advance("reveal",1);
  const after=await balances();
  const delta=[after.xp-before.xp,after.coins-before.coins];
  assert.deepEqual(delta,hit?[25,10]:[0,0]);
  await assert.rejects(advance("reveal",1));
  assert.deepEqual(await balances(),after);
  console.log(JSON.stringify({kind,...(observation?await observation:{}),abortMs:t.abort,firstCommittedMs:t.commit??null,writes:t.writes,score:players[0].score,delta}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.closeAllConnections();server.close();await pool.end()}
