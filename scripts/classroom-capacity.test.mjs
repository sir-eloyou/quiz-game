// Isolated capacity rehearsal. Never points at a production or Supabase host.
// Run with a fresh local PostgreSQL capacity_fixture database and local Next build.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import {performance} from "node:perf_hooks";
import {Pool} from "pg";
import {chromium} from "playwright";

const out="capacity-audit", base="http://127.0.0.1:3000";
let api="http://127.0.0.1:54321";
const dsn=process.env.CAPACITY_DATABASE_URL;
assert(dsn,"CAPACITY_DATABASE_URL is required");
const u=new URL(dsn);
assert.equal(u.hostname,"127.0.0.1","only loopback PostgreSQL allowed");
assert.equal(u.pathname,"/capacity_fixture","non-fixture database refused");
const soak=process.env.CAPACITY_SOAK==="1";
const weak=process.env.CAPACITY_WEAK==="1";
const waves=process.env.CAPACITY_WAVES==="1";
if(waves)assert(weak&&!soak&&process.env.CAPACITY_ENDURANCE!=="1");
const endurance=process.env.CAPACITY_ENDURANCE==="1";
if(endurance)assert(weak&&!soak,"Use CAPACITY_WEAK=1 without CAPACITY_SOAK");
const profile=weak||process.env.CAPACITY_PROFILE==="1";
let drops=0,recovered=0;
const extended=profile||soak||process.env.CAPACITY_EXTENDED==="1";
const pool=new Pool({connectionString:dsn,max:24,connectionTimeoutMillis:extended?80000:10000,statement_timeout:60000});
const teacher=randomUUID(), other=randomUUID(),classId=randomUUID(),quizId=randomUUID();
const pin="246810",sizes=waves||endurance?[200]:profile||soak?[50,100,200]:extended?[10,30,50,100,150,200]:[10,30,50,100],modes=["classic","racing","boss","tug"], measurements=[],browserMetrics=[],browserFailures=[],errors=[];
let attempts=0;
let server,browser,unexpected=0,expectedRejects=0;
await fs.mkdir(out,{recursive:true});
const quantile=(xs,p)=>Number(xs.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*p)-1)].toFixed(1));
const stats=xs=>({count:xs.length,p50Ms:quantile(xs,.5),p95Ms:quantile(xs,.95),maxMs:quantile(xs,1)});
const mbytes=b=>Number((b/1048576).toFixed(1));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const timeout=()=>AbortSignal.timeout(90000);

let sample;
const timings=[];
async function wave(stage,fn){
 const start=performance.now();
 sample={};
 const values=await fn();
 const distributions=Object.fromEntries(Object.entries(sample).map(([k,v])=>[k,{...stats(v),over8s:v.filter(ms=>ms>8000).length}]));
 sample=null;
 timings.push({stage,wallMs:Math.round(performance.now()-start),distributions});
 await fs.writeFile(out+"/waves.json",JSON.stringify(timings,null,2));
 return values;
}
function record(key,ms){
 if(sample)(sample[key]??=[]).push(ms);
}
async function withRole(role,fn,label){
 const before=performance.now();
 const c=await pool.connect();
 const acquired=performance.now();
 record(label+".pool",acquired-before);
 try{
  await c.query("begin");
  await c.query(role==="student"?"set local role anon":"set local role authenticated");
  await c.query("select set_config('test.uid',$1,true)",[role==="teacher"?teacher:role==="other"?other:""]);
  const queryStart=performance.now();
  const val=await fn(c);
  record(label+".query",performance.now()-queryStart);
  await c.query("commit");
  record(label+".held",performance.now()-acquired);
  return val;
 }catch(e){await c.query("rollback").catch(()=>{});throw e}
 finally{c.release();}
}
async function setup(){
 const {rows:[r]}=await pool.query("select current_database() as db,version() as version");
 assert.equal(r.db,"capacity_fixture"); 
 assert.equal((await pool.query("select to_regclass('public.desk_games') as existing")).rows[0].existing,null,"fixture must be empty");
 await pool.query("create schema auth; create schema extensions; create role anon; create role authenticated; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$; grant usage on schema auth to anon,authenticated; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]); create table storage.objects(bucket_id text,name text); create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$; create publication supabase_realtime;");
 await pool.query("insert into auth.users values($1),($2)",[teacher,other]);
 const files=(await fs.readdir("supabase/migrations")).filter(x=>x.endsWith(".sql")).sort();
 for(const f of files){await pool.query(await fs.readFile("supabase/migrations/"+f,"utf8"))}
 if(profile){
  await pool.query(`alter table auth.users add column email_confirmed_at timestamptz,add column banned_until timestamptz,add column deleted_at timestamptz;
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true))$$;`);
  for(const name of ["student_identity","linked_room_admission","linked_student_rewards","linked_hero_unlock",
   ...(waves||endurance?["expanded_hero_shop","public_live_activity","public_match_tug_wait","public_account_rewards"]:[]),
   "room_connection_controls",...(weak?["lobby_snapshot_v1"]:[]),
   ...(waves||endurance?["personal_hero_collection_phase1","personal_hero_collection_phase2","unified_hero_vault"]:[])]){
   const file="supabase/review/"+name+".sql";
   await pool.query(await fs.readFile(file,"utf8"));files.push(file);
  }
 }
 return {database:r.version,migrations:files};
}
async function adapter(){
 server=http.createServer(async(req,res)=>{
  res.setHeader("content-type","application/json");
  if(req.method!=="POST"||req.url!=="/rest/v1/rpc/classroom"){res.writeHead(404);res.end('{"error":"not found"}');return}
  const role=req.headers["x-capacity-role"];
  if(!["student","teacher","other"].includes(role)){res.writeHead(403);res.end('{"error":"fixture role required"}');return}
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const {op,args}=JSON.parse(Buffer.concat(chunks).toString("utf8"));
   const data=await withRole(role,async c=>(await c.query("select public.classroom($1::text,$2::jsonb) as data",[op,JSON.stringify(args)])).rows[0].data,op==="answer"&&!req.headers["x-initial"]?"retry":op);
   if(weak && req.headers["x-drop-after-commit"]==="1" && op==="answer" && data===true){
     drops++;
     res.destroy();
     return;
   }
   res.end(JSON.stringify(data));
  }catch(e){res.writeHead(400);res.end(JSON.stringify({message:e.message}));}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(weak?0:54321,"127.0.0.1",resolve)});
 api="http://127.0.0.1:"+server.address().port;
}
async function rpc(role,op,args,allowError=false,networkIndex=-1){
 attempts++;const start=performance.now();let status=0,bytes=0,data;
 try{
  const delayed=weak && networkIndex>=0;
  const drop=delayed && op==="answer" && networkIndex%10===0;
  const latency=delayed ? 75+(networkIndex*37)%126 : 0;
  if(delayed)await sleep(latency);
  let res;
  try{
   res=await fetch(api+"/rest/v1/rpc/classroom",{method:"POST",headers:{"content-type":"application/json","x-capacity-role":role,...(delayed?{"x-initial":"1"}:{}),...(drop?{"x-drop-after-commit":"1"}:{})},body:JSON.stringify({op,args}),signal:timeout()});
  }catch(error){
    if(!drop||!["UND_ERR_SOCKET","ECONNRESET"].includes(error.cause?.code))throw error;
    await sleep(500);
    const retry=await rpc(role,op,args);
    assert.equal(retry.data,true);
    recovered++;
    return {...retry,ms:performance.now()-start};
  }
  if(delayed)await sleep(latency);
  status=res.status;const body=await res.text();bytes=Buffer.byteLength(body);data=JSON.parse(body);
  if(!res.ok){if(allowError){expectedRejects++;return {data,status,ms:performance.now()-start,bytes}}throw Error(op+" "+status+" "+data.message)}
  if(allowError)throw Error(op+" unexpectedly accepted");
  if(data?.error)throw Error(op+" "+data.error);
  return {data,status,ms:performance.now()-start,bytes};
 }catch(e){unexpected++;errors.push(String(e.message));throw e}
}
async function call(role,op,args,allowError=false){return (await rpc(role,op,args,allowError)).data}
async function batch(n,mode,label,requests){
 const start=performance.now(),cpu=process.cpuUsage(),rss0=process.memoryUsage().rss;let peakRSS=rss0,peakPool=pool.totalCount,peakQueued=pool.waitingCount;
 const sampler=setInterval(()=>{peakRSS=Math.max(peakRSS,process.memoryUsage().rss);peakPool=Math.max(peakPool,pool.totalCount);peakQueued=Math.max(peakQueued,pool.waitingCount)},25);
 let result;try{result=await Promise.all(requests.map(fn=>fn()))}finally{clearInterval(sampler)}
 const wall=performance.now()-start,used=process.cpuUsage(cpu);
 const metrics={players:n,mode,stage:label,...stats(result.map(x=>x.ms)),wallMs:Number(wall.toFixed(1)),requestsPerSecond:Number((result.length*1000/wall).toFixed(1)),responseBytesMax:Math.max(...result.map(x=>x.bytes)),responseBytesTotal:result.reduce((s,x)=>s+x.bytes,0),peakPool,peakQueued,adapterPeakRSSMiB:mbytes(Math.max(peakRSS,process.memoryUsage().rss)),adapterCPUCoreSeconds:Number(((used.user+used.system)/1e6).toFixed(3))};
 measurements.push(metrics);console.log(JSON.stringify(metrics));return result.map(x=>x.data);
}
const questions=Array.from({length:waves?4:endurance?10:2},(_,i)=>({kind:"Multiple choice",text:"Synthetic capacity question "+(i+1),seconds:120,points:1000,options:[{id:"a",text:"Correct response"},{id:"b",text:"Other response"},{id:"c",text:"Alternative"},{id:"d",text:"Different alternative"}],key:["a"],note:"Synthetic capacity exercise."}));
const quiz={id:quizId,title:"Synthetic capacity audit",speed:false,bonus:false,questions};
const students=Array.from({length:extended?200:100},(_,i)=>({id:String(i+1).padStart(4,"0"),name:"Fixture "+String(i+1).padStart(3,"0")}));
const look={characterId:"scripture-nephi",color:"blue",item:"none"};
function payload(code,s){return {code,student:s.id,name:s.name,pin,look}}
function scores(state,expected,n,mode){
 assert.equal(state.board.length,n);
 for(const row of state.board){assert.equal(row.score,expected.get(row.name),"Score mismatch in "+mode+" / "+row.name);}
 assert.equal(new Set(state.board.map(x=>x.id)).size,n);
}
async function browserProof(mode,code,title,seat,n){
 // Browser requests go only to the actual local RPC fixture or local Next app.
 // No synthetic database credentials, tokens or role choice are exposed publicly.
 for(const role of ["teacher","student"]){
  const width=role==="teacher"?1440:390,context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  await context.addInitScript(({code,token})=>{localStorage.setItem("quiz-cinematic-ranks","off");if(token)sessionStorage.setItem("seat:"+code,token);},{code,token:role==="student"?seat.token:""});
  await context.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(api+"/rest/v1/rpc/classroom")){
    if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, OPTIONS"}});return;}
    const response=await fetch(api+"/rest/v1/rpc/classroom",{method:"POST",headers:{"content-type":"application/json","x-capacity-role":role},body:req.postData(),signal:timeout()});
    await route.fulfill({status:response.status,body:await response.text(),headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*"}});return;
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))await route.continue();else await route.abort();
  });
  const page=await context.newPage(),pageErrors=[];
  page.on("pageerror",e=>pageErrors.push(e.message));
  const cdp=await context.newCDPSession(page);await cdp.send("Performance.enable");
  try{
   const start=performance.now();await page.goto(base+"/room/"+code+(role==="student"?"?student=1":""));
   await page.getByText(title,{exact:true}).first().waitFor({timeout:25000});
   const loadMs=performance.now()-start;
   let playersAccessible=0;
   if(role==="teacher"&&mode==="racing"){
    // Racing is deliberately five lanes/page, not an unbounded 3D list.
    // Test every actual page and all unique names; this works both in the
    // current design and in the pending follow-camera revision.
    const track=page.getByRole("region",{name:"Race track",exact:true});
    await track.waitFor({timeout:25000});
    const names=[];
    for(let start=0;start<n;start+=5){
     await track.getByText("Ranks "+(start+1)+"–"+Math.min(start+5,n)+" of "+n,{exact:true}).waitFor();
     const laneNames=await track.locator(".driver strong").allTextContents();
     assert.equal(laneNames.length,Math.min(5,n-start));names.push(...laneNames);
     if(start===0)await page.screenshot({path:out+"/racing-teacher-first-page-100.png",fullPage:false});
     if(start+5<n)await track.getByRole("button",{name:"Next racers",exact:true}).click();
    }
    playersAccessible=new Set(names).size;assert.equal(playersAccessible,n);
    assert.equal(await track.getByRole("button",{name:"Next racers",exact:true}).isDisabled(),true);
   }else if(role==="teacher"){
    // The current host automatically opens the mode-specific focus. It must
    // return to confirmed results before the ordinary leaderboard can be used.
    // Older review branches opt out using the legacy preference.
    await page.waitForFunction(()=>document.querySelector(".rank-ceremony[open]")||(!document.querySelector(".rank-ceremony")&&document.querySelector(".rank-standings")),null,{timeout:25000});
    const focus=page.locator(".rank-ceremony[open]");
    if(await focus.count()){
     await focus.getByRole("button",{name:"Return to results",exact:true}).click();
     await focus.waitFor({state:"hidden"});
    }
    const standings=page.locator(".rank-standings").first();
    const everyone=standings.getByRole("button",{name:"Everyone",exact:true});
    await everyone.waitFor({timeout:25000});await everyone.click();
    await page.waitForFunction(n=>document.querySelector(".rank-standings")?.querySelectorAll(".rank-row").length===n,n);
    const names=await standings.locator(".rank-name > b").allTextContents();
    playersAccessible=new Set(names).size;assert.equal(playersAccessible,n,"exactly 100 unique actual leaderboard players");
   }
   const initial=Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(x=>[x.name,x.value]));
   const view=await page.evaluate(async()=>{const begin=performance.now();let frames=0;await new Promise(resolve=>{function tick(now){frames++;if(now-begin>=1500)resolve();else requestAnimationFrame(tick)}requestAnimationFrame(tick)});return {frames,elapsedMs:performance.now()-begin,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,rankRows:document.querySelectorAll(".rank-row").length,raceLanes:document.querySelectorAll(".circuit .lane").length}});
   const end=Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(x=>[x.name,x.value]));
   assert(view.scrollWidth<=view.viewport+1,"horizontal overflow "+mode+" "+role);assert.deepEqual(pageErrors,[]);
   if(role==="teacher"){if(mode==="racing")assert.equal(view.raceLanes,5);else assert.equal(view.rankRows,n);}
   const result={mode,role,players:n,width,loadMs:Number(loadMs.toFixed(1)),rankRows:view.rankRows,raceLanes:view.raceLanes,playersAccessible,approxRafPerSecond:Number((view.frames*1000/view.elapsedMs).toFixed(1)),jsHeapMiB:mbytes(end.JSHeapUsedSize||0),domNodes:end.Nodes,rendererTaskSeconds:Number(((end.TaskDuration||0)-(initial.TaskDuration||0)).toFixed(3)),windowSeconds:Number((view.elapsedMs/1000).toFixed(2)),pageErrors:pageErrors.length};
   browserMetrics.push(result);console.log("BROWSER "+JSON.stringify(result));
   await page.screenshot({path:out+"/"+mode+"-"+role+"-100.png",fullPage:false});
  }catch(e){await page.screenshot({path:out+"/"+mode+"-"+role+"-FAILED.png",fullPage:false}).catch(()=>{});throw e;}finally{await context.close()}
 }
}
async function resourceSample(){
 const read=file=>fs.readFile("/sys/fs/cgroup/"+file,"utf8");
 const cpu=Number((await read("cpu.stat")).match(/^usage_usec (\d+)/m)[1]);
 return {cpu,groupMiB:mbytes(Number(await read("memory.current"))),adapterMiB:mbytes(process.memoryUsage().rss)};
}
async function isolation(room,seat){
 const id=randomUUID();
 await call("teacher","roster",{id,name:"Separate fixture",students:[students[0]],pins:[{id:students[0].id,pin}]});
 const code=await call("teacher","host",{classId:id,quiz});
 const token=await call("student","join",payload(code,students[0]));
 assert.notEqual(token,seat.token);
 const reject=async(role,args)=>{
  const response=await rpc(role,"state",args,true);
  assert.equal(response.status,400);
  assert.match(response.data.message,/Rejoin using your PIN/);
 };
 await reject("student",{code,token:seat.token});
 await reject("student",{...room,token});
 await reject("other",room);
}
async function scenario(n,mode){
 const title="Capacity "+mode+" "+n;
 const code=await call("teacher","host",{classId,quiz:{...quiz,title}});
 const room={code},group=students.slice(0,n);
 if(mode==="racing")await call("teacher","racing",{...room,count:1});
 if(mode==="boss"||mode==="tug")await call("teacher","arena",{...room,count:mode==="boss"?2:3});
 const admit=()=>batch(n,mode,"simultaneous PIN join",group.map((s,i)=>()=>rpc("student","join",payload(code,s),false,i)));
 const tokens=waves?await wave("entry",admit):await admit();
 assert.equal(new Set(tokens).size,n);assert(tokens.every(t=>typeof t==="string"&&t.length>10));
 const seats=tokens.map(token=>({...room,token}));
 if(waves||endurance)await isolation(room,seats[0]);
 await call("teacher","auto_settings",{...room,count:5});
 assert.equal(await call("teacher","advance",{...room,phase:"lobby",idx:-1}),true);
 let expected=new Map(group.map(s=>[s.name,0]));
 const authError=await rpc("student","auto_tick",{...seats[0],phase:"open",idx:0},true);assert.equal(authError.status,400);
 const began=performance.now(),rounds=[];
 for(let idx=0;idx<questions.length;idx++){
  const start=performance.now(),initial=endurance?await resourceSample():null;
  assert.equal(await call("teacher","auto_tick",{...room,phase:"open",idx}),false);
  const answers=group.map((s,i)=>(idx===0?i%4!==3:i%3!==2)?["a"]:["b"]);
  if(mode==="racing"&&idx===0){assert.equal(await call("student","power",{...seats[0],idx,power:"double"}),true)}
  if(weak){
    const wrong=await rpc("student","answer",{...seats[0],idx:waves||endurance?idx+1:1-idx,answer:["c"]},true);
    assert.match(wrong.data.message,/Round changed/);
  }
  const requests=seats.flatMap((seat,i)=>[()=>rpc("student","answer",{...seat,idx,answer:answers[i]},false,i),()=>rpc("student","state",seat,false,i)]);
  const stagger=idx===1||idx===2;
  if(waves){
   const label="round "+(idx+1);
   const inspect=(view,i)=>{
    assert.equal(view.phase,"open");
    assert.equal(view.idx,idx);
    assert(!view.q?.key&&!view.q?.note);
    assert(view.board.every(p=>!("token" in p||"student" in p||"answers" in p||p.last)));
    assert.equal(view.board.find(p=>p.id===view.mine)?.name,group[i].name);
   };
   await wave(label+(stagger?" defer":" overlap"),()=>Promise.all(seats.map(async(seat,i)=>{
    const start=performance.now();
    const answer=rpc("student","answer",{...seat,idx,answer:answers[i]},false,i);
    const poll=async key=>{
     const response=await rpc("student","state",seat,false,i);
     record(key,response.ms);
     inspect(response.data,i);
     return response.data;
    };
    const scheduled=stagger?null:poll("scheduled");
    const ack=await answer;
    assert.equal(ack.data,true);
    record("ack",ack.ms);
    record(i%10===0?"ackRecovered":"ackDirect",ack.ms);
    await scheduled;
    const fresh=await poll("refresh");
    assert(fresh.board.find(p=>p.id===fresh.mine).answered);
    record("confirmed",performance.now()-start);
   })));
  }else{
  const submitted=await batch(n,mode,"round "+(idx+1)+" concurrent answer + poll",requests);
  for(let i=0;i<n;i++){assert.equal(submitted[2*i],true);assert.equal(submitted[2*i+1].phase,"open");assert(!submitted[2*i+1].q?.key,"answer key leaked before reveal")}
  }
  const retry=await batch(n,mode,"round "+(idx+1)+" duplicate conflicting answer retry",seats.map(seat=>()=>rpc("student","answer",{...seat,idx,answer:["c"]})));
  assert(retry.every(x=>x===true),"duplicate retry not acknowledged");
  if(weak){
    const {rows}=await pool.query("select p->>'name' as name,p->'answers'->$2::text->'value' as value from desk_games cross join lateral jsonb_array_elements(players) p where code=$1",[code,String(idx)]);
    const stored=new Map(rows.map(r=>[r.name,r.value]));
    assert.equal(stored.size,n);
    group.forEach((s,i)=>assert.deepEqual(stored.get(s.name),answers[i]));
  }
  assert.equal((await call("teacher","state",room)).autoReady,true);
  const reveal=await batch(n,mode,"round "+(idx+1)+" simultaneous Auto Next reveal",Array.from({length:8},()=>()=>rpc("teacher","auto_tick",{...room,phase:"open",idx})));
  assert.equal(reveal.filter(Boolean).length,1,"exactly one reveal");
  let state=await call("teacher","state",room);assert.equal(state.phase,"reveal");
  for(let i=0;i<n;i++)if(answers[i][0]==="a")expected.set(group[i].name,expected.get(group[i].name)+((mode==="racing"&&idx===0&&i===0)?2000:1000));
  scores(state,expected,n,mode);
  assert.equal(await call("teacher","auto_tick",{...room,phase:"reveal",idx}),false,"server reveal delay must hold");
  if(waves){
   const label="round "+(idx+1)+(stagger?" spread":" burst");
   for(const op of ["state","join"]){
    await wave(label+" "+op,async()=>{
     const start=performance.now();
     await Promise.all(seats.map(async(seat,i)=>{
      if(stagger)await sleep((i*103)%4000);
      const v=await rpc("student",op,op==="join"?payload(code,group[i]):seat,false,i);
      record("service",v.ms);
      record("fromWave",performance.now()-start);
      if(op==="join")assert.equal(v.data,tokens[i]);
      else{
       assert.equal(v.data.phase,"reveal");
       assert.equal(v.data.mine,state.board.find(p=>p.name===group[i].name).id);
       assert(v.data.board.every(p=>!("token" in p||"student" in p||"answers" in p)&&
        (p.id===v.data.mine||!Object.hasOwn(p.last??{},"value"))));
      }
     }));
    });
   }
  }else if(idx===0||(endurance&&idx%4===0)){
   const restored=await batch(n,mode,"concurrent PIN reconnect",group.map((s,i)=>()=>rpc("student","join",payload(code,s),false,i)));
   assert.deepEqual(restored,tokens,"each real seat token was restored");
   const states=await batch(n,mode,"reconnect state polling",seats.map(seat=>()=>rpc("student","state",seat)));
   assert(states.every((s,i)=>s.phase==="reveal"&&s.board.length===n&&s.mine===state.board.find(p=>p.name===group[i].name).id));
   if(soak){
    // Exercise long-lived seats with staggered reads and periodic synchronized bursts.
    const began=performance.now(), samples=[];
    let waves=0;
    while(performance.now()-began<180000){
      const start=performance.now();
      const responses=await Promise.allSettled(seats.map(async(seat,i)=>{
        if(waves%10!==0)await sleep((i*37)%1800);
        const value=await rpc("student","state",seat);
        assert.equal(value.data.mine,states[i].mine);
        assert.equal(value.data.phase,"reveal");
        samples.push(value.ms);
      }));
      const failures=responses.filter(x=>x.status==="rejected");
      assert.equal(failures.length,0,"lost seat, unexpected phase or failed poll");
      waves++;
      await sleep(Math.max(0,2000-(performance.now()-start)));
    }
    const metric={players:n,mode,stage:"three minute reveal polling",waves,...stats(samples)};
    measurements.push(metric);console.log(JSON.stringify(metric));
   }
   if(n===100&&!extended){
    await call("teacher","auto_settings",{...room,count:0});
    try{await browserProof(mode,code,title,seats[0],n)}catch(e){browserFailures.push({mode,error:e.message});console.error("Browser proof failure: "+mode+" "+e.message)}
    await call("teacher","auto_settings",{...room,count:5});
   }
  }
  const polls=[];
  if(endurance){
   const ids=new Map(state.board.map(p=>[p.name,p.id]));
   const until=Math.max(start+60000,performance.now()+5100);
   do{
    await Promise.all(seats.map(async(seat,i)=>{
     await sleep((i*37)%4000);
     const {data,ms}=await rpc("student","state",seat,false,i);
     assert.equal(data.mine,ids.get(group[i].name));
     assert.equal(data.phase,"reveal");
     assert.equal(data.idx,idx);
     assert.equal(data.board.length,n);
     assert(data.board.every(p=>!('token' in p||'student' in p||'answers' in p)&&
       (p.id===data.mine||!Object.hasOwn(p.last??{},'value'))));
     polls.push(ms);
    }));
   }while(performance.now()<until);
  }
  const xpBefore=(await pool.query("select student,xp,coins from desk_pins where owner=$1 and class_id=$2 order by student",[teacher,classId])).rows;
  if(!waves&&!endurance)await pool.query("update desk_games set auto_revealed_at=clock_timestamp()-interval '10 seconds' where code=$1",[code]);
  const transition=await batch(n,mode,"round "+(idx+1)+" concurrent next / finish",Array.from({length:8},()=>()=>rpc("teacher","auto_tick",{...room,phase:"reveal",idx})));
  assert.equal(transition.filter(Boolean).length,1);
  state=await call("teacher","state",room);assert.equal(state.phase,idx<questions.length-1?"open":"finished");
  if(idx===questions.length-1){
   scores(state,expected,n,mode);
   const xpAfter=(await pool.query("select student,xp,coins from desk_pins where owner=$1 and class_id=$2 order by student",[teacher,classId])).rows;
   assert(xpAfter.some((x,i)=>x.xp>xpBefore[i].xp),"actual rewards were saved");
   const stale=await batch(n,mode,"stale final retries",Array.from({length:8},()=>()=>rpc("teacher","auto_tick",{...room,phase:"reveal",idx})));
   assert(stale.every(x=>x===false));
   assert.deepEqual((await pool.query("select student,xp,coins from desk_pins where owner=$1 and class_id=$2 order by student",[teacher,classId])).rows,xpAfter,"rewards did not duplicate");
  }
  if(endurance){
   const end=await resourceSample(),now=performance.now();
   assert.equal(drops,(idx+1)*n/10);
   assert.equal(recovered,drops);
   const round={round:idx+1,elapsedSeconds:+((now-began)/1000).toFixed(2),
    revealPoll:stats(polls),attempts,drops,recovered,unexpected,
    meanGroupCores:+((end.cpu-initial.cpu)/(1000*(now-start))).toFixed(3),
    groupMiB:end.groupMiB,adapterMiB:end.adapterMiB};
   rounds.push(round);
   await fs.writeFile(out+"/progress.tmp",JSON.stringify({rounds,measurements},null,2));
   await fs.rename(out+"/progress.tmp",out+"/endurance.json");
   console.log("CHECKPOINT",JSON.stringify(round));
  }
 }
 console.log("VERIFIED "+mode+" "+n+" students: "+questions.length+" rounds, "+n+" unique seats, exact points, reconnect, guarded auto transitions and final rewards");
}
let setupInfo,success=false;
try{
 setupInfo=await setup();await adapter();
 await call("teacher","roster",{id:classId,name:"Synthetic capacity class",students,pins:students.map(s=>({id:s.id,pin}))});
 await withRole("teacher",c=>c.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[quizId,JSON.stringify(quiz)]));
 if(!extended)browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 for(const n of sizes)await scenario(n,"classic");
 if(!profile&&!soak)for(const mode of modes.slice(1))await scenario(100,mode);
 if(weak){assert.equal(drops,waves?80:endurance?200:70);assert.equal(recovered,drops)}
 if(profile&&!weak){
  // Measure the same verification cost without a game lock or seat update.
  for(const n of sizes){
   const started=performance.now();
   const samples=await Promise.all(students.slice(0,n).map(async s=>{
    const at=performance.now();
    const result=await pool.query("select extensions.crypt($1,hash)=hash as ok from desk_pins where owner=$2 and class_id=$3 and student=$4",[pin,teacher,classId,s.id]);
    assert.equal(result.rows[0].ok,true);
    return performance.now()-at;
   }));
   const metric={players:n,stage:"isolated PIN check",...stats(samples),wallMs:Math.round(performance.now()-started)};
   measurements.push(metric);console.log(JSON.stringify(metric));
  }
 }
 assert.equal(unexpected,0);
 assert.deepEqual(browserFailures,[],"all browser mode proofs must pass");
 success=true;
}finally{
 const state=await pool.query("select datname,xact_commit,xact_rollback,blks_read,blks_hit,temp_files,temp_bytes,deadlocks from pg_stat_database where datname=current_database()").catch(()=>({rows:[]}));
 const report={success,drops,recovered,attempts,unexpectedErrorRate:attempts?unexpected/attempts:null,scope:weak?"Classic synthetic PIN over loopback HTTP, 24 connections. Injected 150-400ms round trip on joins, reconnects and answer/poll bursts. 10% post-commit answer reply loss with 500ms retry delay.":profile?"Current classroom SQL. Classic 50/100/200 synthetic seats over loopback, 24 connections. PIN verification measured separately after games.":soak?"Isolated Classic 50/100/200 with three minutes per size of reveal polling. No browser or hosted service.":extended?"Synthetic SQL and HTTP only, up to 200 Classic, 100 other modes, 24 connections, 80s pool wait.":"Loopback HTTP adapter, actual repository SQL migrations on an isolated PostgreSQL service; synthetic 10/30/50/100 classic and 100 Racing/Boss/Tug. 24 database connections. Not Supabase production or a maximum capacity claim.",setupInfo,unexpectedErrors:unexpected,expectedAuthorizationRejections:expectedRejects,errors,measurements,browserMetrics,browserFailures,postgresStats:state.rows,processMaxRSSMiB:Number((process.resourceUsage().maxRSS/1024).toFixed(1))};
 console.log(JSON.stringify({success,attempts,unexpected,expectedRejects,unexpectedErrorRate:report.unexpectedErrorRate}));
 await fs.writeFile(out+"/capacity-results.json",JSON.stringify(report,null,2));
 if(browser)await browser.close();
 if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}
 await pool.end();
}
