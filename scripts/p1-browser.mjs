// Isolated synthetic provider for the built application. No hosted endpoints.
import {setup,students,teacher,classId,quiz,room,request,pool,pin,errors} from "./p1-fixture.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";
import {writeFileSync} from "node:fs";
const base="http://127.0.0.1:3513",api="http://127.0.0.1:54989";
const cacheTest=process.env.P1_CACHE==="1";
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
 }catch(e){
   res.writeHead(400);
   res.end(JSON.stringify({message:e.message==="Rejoin using your PIN"?e.message:"Test RPC failed"}));
 }
});
const now=()=>Math.round(performance.now());
let browser;
async function run(linked,i,alias,group,trial,barrier){
 const p=students[i];
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block"});
 if(linked)await ctx.addCookies([{url:base,name:"sb-127-auth-token",value:session(p)}]);
 const page=await ctx.newPage(),pending=new Map(),rpc=[];
 page.setDefaultTimeout(45000);
 const cdp=await ctx.newCDPSession(page);
 await cdp.send("Network.enable");
 await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:250,downloadThroughput:500000,uploadThroughput:125000,connectionType:"cellular3g"});
 if(!cacheTest)await ctx.route("**/*",r=>[base,api].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
 page.on("request",r=>{
  if(!r.url().startsWith(api)||r.method()==="OPTIONS")return;
  const op=r.postDataJSON()?.op||r.url().split("/").pop().split("?")[0];
  pending.set(r,{op,start:now()});
 });
 page.on("requestfinished",r=>{
  const x=pending.get(r);if(x)rpc.push({op:x.op,ms:now()-x.start});
 });
 const owners=[];page.on("response",async res=>{if(res.url().startsWith(api)&&res.request().postDataJSON()?.op==="state"){try{const s=await res.json();if(s.mine)owners.push(s.board.find(b=>b.id===s.mine)?.name)}catch{}}});
 const result={trial,group,i,path:linked?"linked":"manual",rpc};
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
  else{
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
  if(linked)assert(rpc.some(x=>x.op==="preview")&&rpc.some(x=>x.op==="read"));
  if(cacheTest){
   const samples=[];
   let bytes=0,hits=0;
   cdp.on("Network.loadingFinished",e=>bytes+=e.encodedDataLength);
   cdp.on("Network.requestServedFromCache",()=>hits++);
   cdp.on("Network.responseReceived",e=>{if(e.response.fromDiskCache)hits++});
   const resume=page.getByRole("link",{name:/Continue playing/});
   for(const cold of trial===1?[true,false]:[false,true]){
     if(cold)await cdp.send("Network.clearBrowserCache");
     const initial=owners.length;
     bytes=hits=0;
     const t0=now();
     await page.goto(base,{waitUntil:"domcontentloaded"});
     await resume.waitFor();
     const checked=owners.length;
     assert(checked>initial);
     const homeBytes=bytes,homeHits=hits;
     bytes=hits=0;
     const t1=now();
     await resume.click();
     await lobby();
     const t2=now();
     assert(owners.length>checked&&owners.every(n=>n===p.name));
     assert.equal(rpc.filter(x=>x.op==="join").length,1);
     const sample={cold,home:t1-t0,click:t2-t1,total:t2-t0,homeBytes,homeHits,bytes,hits};
     samples.push(sample);console.log(result.path,trial,JSON.stringify(sample));
   }
   // Revoke only the disposable fixture after home validation, before click.
   await page.goto(base,{waitUntil:"domcontentloaded"});
   await resume.waitFor();
   const code=new URL(await resume.getAttribute("href"),base).pathname.split("/").pop();
   if(linked)await pool.query("update student_identity_private.links set state='revoked',blocked=true,revoked_at=clock_timestamp() where id=$1",[p.linkId]);
   else await pool.query("update desk_games set players=jsonb_set(players,'{0,token}',to_jsonb(gen_random_uuid()::text)) where code=$1",[code]);
   const denied=page.waitForResponse(r=>r.url().startsWith(api)&&r.request().postDataJSON()?.op==="state"&&r.status()===(linked?200:400));
   await resume.click();
   const rejection=await (await denied).json();
   assert.match(rejection.error||rejection.message,/^(Linked classroom access unavailable|Rejoin using your PIN)/);
   await page.getByText(/Seat unavailable/).first().waitFor();
   assert.equal(await page.locator(".seat-grid").count(),0);
   assert.equal(rpc.filter(x=>x.op==="join").length,1);
   return {path:result.path,trial,samples,revocationDenied:true};
  }
  const reconnect=now();
  await page.goto(base,{waitUntil:"domcontentloaded"});
  const resume=page.getByRole("link",{name:/Continue playing/});
  await resume.waitFor();const back=now();
  await resume.click();await lobby();
  result.resumeClick=now()-back;result.resumeTotal=now()-reconnect;
  assert.equal(rpc.filter(x=>x.op==="join").length,1);
  assert(owners.length>=2&&owners.every(name=>name===p.name));
  console.log(JSON.stringify(result));
  return result;
 }catch(e){
   console.error("Failed at",new URL(page.url()).pathname.split("/")[1],rpc.map(x=>x.op),e.name);
   await page.screenshot({path:"/workspace/outputs/web-resume/p1-debug.png"}).catch(()=>{});
   throw e;
 }finally{await ctx.close()}
}
try{
 await setup(8);
 await new Promise((resolve,reject)=>provider.once("error",reject).listen(54989,"127.0.0.1",resolve));
 browser=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--no-sandbox","--disable-webgl","--disable-background-timer-throttling"]});
 for(const [trial,group,linked] of cacheTest?[[1,1,false],[1,1,true],[2,1,true],[2,1,false]]:[[1,1,false],[1,1,true],[2,1,true],[2,1,false],[3,4,false],[3,4,true]]){
  const code=(await room(teacher,"host",{classId,quiz})).value;
  const alias=(await pool.query("select code from quest_private.short_codes where room_code=$1",[code])).rows[0].code;
  let release,ready=0;
  const gate=new Promise(r=>release=r);
  const sync=()=>{if(++ready===group)release();return gate};
  const rows=await Promise.all(Array.from({length:group},(_,i)=>run(linked,cacheTest?trial-1:i,alias,group,trial,sync)));
  assert.equal((await room(teacher,"state",{code})).value.board.length,group);
  results.push(...rows);assert.equal(errors,cacheTest?results.filter(r=>r.path==="manual").length:0);
  writeFileSync(cacheTest?"p1-cache.json":"p1-browser.json",JSON.stringify({version:browser.version(),results},null,2)+"\n");
 }
}finally{await browser?.close();provider.close();await pool.end()}
