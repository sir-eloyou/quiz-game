// Isolated synthetic provider for the built application. No hosted endpoints.
import {setup,students,teacher,classId,quiz,room,request,pool,pin,errors} from "./p1-fixture.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";
import {writeFileSync} from "node:fs";
const base="http://127.0.0.1:3513",api="http://127.0.0.1:54989";
const sessions=new Map(),results=[];
const encode=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
function session(p){
 const user={id:p.uid,aud:"authenticated",role:"authenticated",email:"example@example.invalid",email_confirmed_at:new Date().toISOString(),app_metadata:{provider:"email"},user_metadata:{},identities:[]};
 const exp=Math.floor(Date.now()/1000)+7200;
 const token=encode({alg:"HS256",typ:"JWT"})+"."+encode({sub:p.uid,exp,role:"authenticated",aud:"authenticated",session_id:p.session})+".fixture";
 sessions.set("Bearer "+token,{user,p});
 return "base64-"+encode({user,access_token:token,expires_at:exp,expires_in:7200,token_type:"bearer",refresh_token:"fixture"});
}
const provider=http.createServer(async(req,res)=>{
 res.setHeader("content-type","application/json");
 res.setHeader("Access-Control-Allow-Origin",base);
 res.setHeader("Access-Control-Allow-Headers","*");
 res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
 if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
 const auth=sessions.get(req.headers.authorization);
 if(req.url==="/auth/v1/user"&&auth)return res.end(JSON.stringify(auth.user));
 const name=req.url.split("?")[0].split("/").pop();
 if(!["classroom","quest_linked_room","quest_hero_play","cq_resolve_short_code"].includes(name))return res.end("[]");
 try{
  const parts=[];for await(const x of req)parts.push(x);
  const body=JSON.parse(Buffer.concat(parts).toString());
  const r=name==="cq_resolve_short_code"?await request(auth?.p,"alias",null,{code:body.p_code}):await request(auth?.p,name,body.op,body.args);
  res.end(JSON.stringify(r.value));
 }catch{console.error("failed",name);res.writeHead(400);res.end('{"message":"Test RPC failed"}')}
});
const now=()=>Math.round(performance.now());
let browser;
async function run(linked,i,alias,group,trial,barrier,fallback=false){
 const p=students[i];
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block"});
 if(linked)await ctx.addCookies([{url:base,name:"sb-127-auth-token",value:session(p)}]);
 const origin=now();
 const page=await ctx.newPage(),pending=new Map(),rpc=[];
 page.setDefaultTimeout(45000);
 const cdp=await ctx.newCDPSession(page);
 await cdp.send("Network.enable");
 await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:250,downloadThroughput:500000,uploadThroughput:125000,connectionType:"cellular3g"});
 await ctx.route("**/*",r=>[base,api].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
 page.on("request",r=>{
  if(!r.url().startsWith(api)||r.method()==="OPTIONS")return;
  const op=r.postDataJSON()?.op||r.url().split("/").pop().split("?")[0];
  pending.set(r,{op,start:now(),api:new URL(r.url()).pathname.split("/").pop(),context:r.postDataJSON()?.args?.context});
 });
 page.on("requestfinished",r=>{
  const x=pending.get(r);if(x)rpc.push({op:x.op,api:x.api,context:x.context,start:x.start-origin,ms:now()-x.start});
 });
 const owners=[];page.on("response",async res=>{if(res.url().startsWith(api)&&res.request().postDataJSON()?.op==="state"){try{const s=await res.json();if(s.mine)owners.push(s.board.find(b=>b.id===s.mine)?.name)}catch{}}});
 const result={pair:Number(process.env.PAIR),trial,group,i,path:linked?"linked":"manual",rpc};
 const painted=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
 const lobby=async()=>{
  await page.getByText("Connected",{exact:false}).first().waitFor();
  await page.getByRole("button",{name:"Ready",exact:true}).first().waitFor();
  await painted();
 };
 try{
  await page.goto(base,{waitUntil:"domcontentloaded"});
  const start=page.getByRole("link",{name:"Join Game",exact:true}).first();
  await start.waitFor();
  await page.waitForTimeout(1100);
  const t=now();await start.click();
  const input=page.getByPlaceholder("K7F3QX");
  await input.waitFor();result.nav=now()-t;
  await input.fill(alias);
  const button=page.locator("form.join-fields button[type=submit]:enabled");
  if(linked)await page.getByLabel("Main Hero selection").waitFor();
  if(fallback){
   await page.getByRole("button",{name:"Use Student ID & PIN instead"}).click();
   await page.getByLabel("Main Hero selection").waitFor({state:"hidden"});
  }
  if(!linked||fallback){
   await page.getByLabel("Student ID").fill(p.student);
   await page.getByLabel("Class PIN").fill(pin);
   await page.getByPlaceholder("Your name").fill(p.name);
  }
  await button.waitFor();await button.scrollIntoViewIfNeeded();
  const ready=now();result.form=ready-t-result.nav;
  await barrier();
  const click=now();await button.click();await lobby();
  result.admit=now()-click;result.total=ready-t+result.admit;
  assert.equal(rpc.filter(x=>x.op==="join").length,1);
  assert(rpc.some(x=>x.op==="cq_resolve_short_code"));
  if(linked){
   const previews=rpc.filter(x=>x.op==="preview");
   const reads=rpc.filter(x=>x.api==="quest_hero_play"&&x.context==="class");
   assert.equal(previews.length,1);assert.equal(reads.length,1);
   const user=rpc.find(x=>x.op==="user"&&x.start>=t-origin);
   assert(user);
   result.checkSpan=reads[0].start+reads[0].ms-Math.min(previews[0].start,user.start);
   result.overlap=Math.max(0,Math.min(previews[0].start+previews[0].ms,user.start+user.ms)-Math.max(previews[0].start,user.start));
  }
  assert.equal(rpc.find(x=>x.op==="join").api,linked&&!fallback?"quest_linked_room":"classroom");
  const beforeHome=owners.length;
  const reconnect=now();
  await page.goto(base,{waitUntil:"domcontentloaded"});
  const resume=page.getByRole("link",{name:/Continue playing/});
  await resume.waitFor();const back=now();
  assert(owners.length>beforeHome);const beforeResume=owners.length;
  await resume.click();await lobby();
  result.resumeClick=now()-back;result.resumeTotal=now()-reconnect;
  assert.equal(rpc.filter(x=>x.op==="join").length,1);
  assert(owners.length>beforeResume&&owners.every(name=>name===p.name));
  if(!fallback)console.log(JSON.stringify(result));
  return result;
 }catch(e){
   console.error("Failed at",new URL(page.url()).pathname.split("/")[1],rpc.map(x=>x.op),e.name);

   throw e;
 }finally{await ctx.close()}
}
try{
 await setup(8);
 await new Promise((resolve,reject)=>provider.once("error",reject).listen(54989,"127.0.0.1",resolve));
 browser=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox","--disable-webgl","--disable-background-timer-throttling"]});
 for(const [trial,group,linked] of [[1,1,false],[1,1,true],[2,1,true],[2,1,false],[3,4,false],[3,4,true]]){
  const code=(await room(teacher,"host",{classId,quiz})).value;
  const alias=(await pool.query("select code from quest_private.short_codes where room_code=$1",[code])).rows[0].code;
  let release,ready=0;
  const gate=new Promise(r=>release=r);
  const sync=()=>{if(++ready===group)release();return gate};
  const rows=await Promise.all(Array.from({length:group},(_,i)=>run(linked,i,alias,group,trial,sync)));
  assert.equal((await room(teacher,"state",{code})).value.board.length,group);
  results.push(...rows);assert.equal(errors,0);
  writeFileSync("p1-browser.json",JSON.stringify({version:browser.version(),results},null,2)+"\n");
 }
 const fallbackRoom=(await room(teacher,"host",{classId,quiz})).value;
 const fallbackAlias=(await pool.query("select code from quest_private.short_codes where room_code=$1",[fallbackRoom])).rows[0].code;
 await run(true,4,fallbackAlias,1,4,async()=>{},true);
 assert.equal((await room(teacher,"state",{code:fallbackRoom})).value.board.length,1);
 console.log("PASS signed-in manual PIN fallback and reconnect");
 // Untimed denials on a new room. No actual student credentials.
 const code=(await room(teacher,"host",{classId,quiz})).value;
 const a=students[0],b=students[1];
 const args={code,linkId:a.linkId,name:a.name,look:{characterId:"fox",color:"blue",item:"none"}};
 const denied=async(actor,op,args)=>{
  const r=await pool.connect();
  try{
   await r.query("begin");
   await r.query("set local role authenticated");
   await r.query("select set_config('test.uid',$1,true),set_config('test.session',$2,true)",[actor.uid,actor.session]);
   const response=(await r.query("select public.quest_linked_room($1,$2) v",[op,args])).rows[0].v;
   assert(response.error&&!response.studentName&&!response.className&&!response.ok);
   await r.query("commit");
  }finally{r.release()}
 };
 await denied(b,"preview",{code,linkId:a.linkId});
 await denied(b,"join",args);
 const h="dragon";
 assert.equal((await pool.query("select quest_rewards_private.hero_cost($1) cost",[h])).rows[0].cost,30);
 await denied(a,"join",{...args,personalHero:h});
 await pool.query("update student_identity_private.links set state='revoked',blocked=true,revoked_at=clock_timestamp() where id=$1",[a.linkId]);
 await denied(a,"join",args);
 assert.equal((await room(teacher,"state",{code})).value.board.length,0);
 console.log("PASS foreign preview, foreign join, locked hero, revoked join, zero seats");
}finally{await browser?.close();provider.close();await pool.end()}
