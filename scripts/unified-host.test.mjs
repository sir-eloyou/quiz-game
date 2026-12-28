// Actual browser + isolated Postgres RPC integration. Explicitly refuse non-loopback/non-fixture DSN.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import {Pool} from "pg";
import {chromium} from "playwright";
const dsn=process.env.CAPACITY_DATABASE_URL;assert(dsn);
const d=new URL(dsn);assert.equal(d.hostname,"127.0.0.1");assert.equal(d.pathname,"/capacity_fixture");
const db=new Pool({connectionString:dsn,max:10});
const userId=randomUUID(),otherId=randomUUID(),quizId=randomUUID(),classId=randomUUID(),oldQuizId=randomUUID();
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000",api="http://127.0.0.1:54321";
const out="unified-host-proof";await fs.mkdir(out,{recursive:true});
const date="2026-12-27T00:00:00Z";
const user={id:userId,aud:"authenticated",role:"authenticated",email:"fixture@example.invalid",email_confirmed_at:date,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]};
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const token=b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:userId,exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})+".synthetic";
const cookieValue="base64-"+b64({access_token:token,refresh_token:"synthetic",token_type:"bearer",expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,user});
const questions=Array.from({length:10},(_,i)=>({text:"Fixture question "+(i+1),time_limit:20,options:[{text:"Correct",is_correct:true},{text:"Wrong A",is_correct:false},{text:"Wrong B",is_correct:false},{text:"Wrong C",is_correct:false}]}));
const look={characterId:"fox",color:"blue",item:"none"};
const students=[{id:"0001",name:"Fixture Learner A"},{id:"0002",name:"Fixture Learner B"}];
const expectedMode={classic:{arena:null,racing:false},racing:{arena:null,racing:true},boss:{arena:"boss",racing:false},tug:{arena:"tug",racing:false}};
const modeNames={classic:"Classic",racing:"Racing Mode",boss:"Boss Battle",tug:"Tug of War"};
async function as(uid,fn){const c=await db.connect();try{await c.query("begin");await c.query(uid?"set local role authenticated":"set local role anon");await c.query("select set_config('test.uid',$1,true)",[uid??""]);const r=await fn(c);await c.query("commit");return r}catch(e){await c.query("rollback");throw e}finally{c.release()}}
const rpc=(uid,op,args)=>as(uid,async c=>(await c.query("select public.classroom($1,$2::jsonb) as data",[op,JSON.stringify(args)])).rows[0].data);
let server,browser;
try{
 assert.equal((await db.query("select to_regclass('public.quizzes') as val")).rows[0].val,null,"Refuse non-empty fixture");
 await db.query("create schema auth; create schema extensions; create role anon; create role authenticated; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$; grant usage on schema auth to anon,authenticated; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]); create table storage.objects(bucket_id text,name text); create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$; create publication supabase_realtime;");
 await db.query("insert into auth.users values($1),($2)",[userId,otherId]);
 for(const f of (await fs.readdir("supabase/migrations")).filter(x=>x.endsWith(".sql")).sort())await db.query(await fs.readFile("supabase/migrations/"+f,"utf8"));
 // Seed canonical classic only, not imported desk_docs duplicate.
 await db.query("insert into quizzes(id,title,owner) values($1,$2,$3)",[quizId,"DEMO – Fixture 10 Question Classic",userId]);
 const keys=[];
 for(const [i,q] of questions.entries()){const qid=randomUUID();await db.query("insert into questions(id,quiz_id,text,time_limit,position) values($1,$2,$3,$4,$5)",[qid,quizId,q.text,q.time_limit,i]);for(const [j,o]of q.options.entries()){const oid=randomUUID();await db.query("insert into options(id,question_id,text,is_correct,position) values($1,$2,$3,$4,$5)",[oid,qid,o.text,o.is_correct,j]);if(o.is_correct)keys[i]=oid}}
 await rpc(userId,"roster",{id:classId,name:"Fixture class",students,pins:students.map(s=>({id:s.id,pin:"123456"}))});
 await db.query("insert into desk_docs(owner,id,kind,data) values($1,$2,'quiz',$3)",[userId,oldQuizId,JSON.stringify({id:oldQuizId,title:"Original classroom fixture",questions:[{kind:"Multiple choice",text:"Original question",seconds:20,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"],note:""}]})]);
 await assert.rejects(rpc(otherId,"host_unified",{quizId,classId:null,mode:"classic",teams:0}),/Quiz unavailable/);
 await assert.rejects(rpc(null,"host_unified",{quizId,classId:null,mode:"classic",teams:0}),/Sign in/);
 await assert.rejects(rpc(userId,"host_unified",{quizId,classId:null,mode:"boss",teams:2}),/grouping/);
 await assert.rejects(rpc(userId,"host_unified",{quizId,classId:null,mode:"tug",teams:0}),/grouping/);
 const original=await rpc(userId,"host",{classId,quiz:{id:oldQuizId,title:"Original classroom fixture",questions:[{kind:"Multiple choice",text:"Original question",seconds:20,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"],note:""}]}});
 assert.equal(await rpc(null,"room_kind",{code:original}),"class");
 const bad=await rpc(null,"join",{code:original,student:"0001",pin:"bad",name:"Intruder",look});assert(bad.error);
 const approved=await rpc(null,"join",{code:original,student:"0001",pin:"123456",name:"Original learner",look});assert.equal(typeof approved,"string");
 server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,api),authorized=req.headers.authorization==="Bearer "+token,uid=authorized?userId:null;
  res.setHeader("Access-Control-Allow-Origin",base);res.setHeader("Access-Control-Allow-Headers","*");res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");res.setHeader("Content-Type","application/json");
  if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
  try{
   if(url.pathname==="/auth/v1/user"){if(!uid){res.writeHead(401);return res.end(JSON.stringify({message:"Fixture signed out"}))}return res.end(JSON.stringify(user))}
   if(url.pathname==="/rest/v1/rpc/classroom"&&req.method==="POST"){const chunks=[];for await(const ch of req)chunks.push(ch);const body=JSON.parse(Buffer.concat(chunks));return res.end(JSON.stringify(await rpc(uid,body.op,body.args)))}
   if(!uid||req.method!=="GET"){res.writeHead(403);return res.end(JSON.stringify({message:"Fixture authorization required"}))}
   let data;
   if(url.pathname==="/rest/v1/quizzes"){const rows=await as(uid,async c=>(await c.query("select id,title,updated_at from quizzes where owner=$1",[uid])).rows);const list=rows.map(r=>({...r,questions:[{count:10}]}));data=url.searchParams.has("id")?list.find(r=>r.id===url.searchParams.get("id").replace("eq.","")):list}
   else if(url.pathname==="/rest/v1/desk_docs"){const rows=await as(uid,async c=>(await c.query("select kind,data from desk_docs where owner=$1",[uid])).rows);data=url.searchParams.get("kind")==="eq.class"?rows.filter(r=>r.kind==="class"):rows}
   else if(url.pathname==="/rest/v1/games"||url.pathname==="/rest/v1/desk_games")data=[];
   else{res.writeHead(404);return res.end(JSON.stringify({message:"Unmodeled fixture endpoint"}))}
   res.end(JSON.stringify(data??null));
  }catch(e){res.writeHead(400);res.end(JSON.stringify({message:e.message}))}
 });
 await new Promise((r,j)=>{server.once("error",j);server.listen(54321,"127.0.0.1",r)});
 browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox"]});
 const logs=[];
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});await context.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  await context.route("**/*",r=>[base,api,"data:","blob:"].some(prefix=>r.request().url().startsWith(prefix))?r.continue():r.abort());
  const page=await context.newPage();page.setDefaultTimeout(14000);
  for(const mode of Object.keys(expectedMode))for(const audience of ["guest","class"]){
   await page.goto(base+"/quizzes");
   await page.getByRole("link",{name:"Host game",exact:true}).click();
   await page.getByRole("heading",{name:"Host setup"}).waitFor();
   await page.getByRole("button",{name:new RegExp("^"+modeNames[mode])}).click();
   if(audience==="class")await page.getByLabel("Class roster").selectOption(classId);else await page.getByRole("radio",{name:/Guest \/ no class/}).check();
   if(mode==="classic")await page.getByRole("button",{name:"3 teams",exact:true}).click();
   if(mode==="racing")await page.getByRole("button",{name:"Individual",exact:true}).click();
   if(mode==="boss"||mode==="tug")assert.equal(await page.getByRole("group",{name:"Grouping"}).count(),0);
   if(mode==="boss")assert(await page.getByText("Shared boss · individual scores",{exact:true}).count());
   if(mode==="tug")assert(await page.getByText("Team Blaze vs Team Tide",{exact:true}).count());
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   if(audience==="class"||mode==="classic")await page.screenshot({path:out+"/setup-"+width+"-"+mode+"-"+audience+".png",fullPage:true});
   await page.getByRole("button",{name:"Create lobby →",exact:true}).click();
   await page.waitForURL(/\/room\/\d{7}/,{timeout:20000});const code=page.url().split("/").pop();
   const state=await rpc(userId,"state",{code});assert.equal(state.host,true);assert.equal(state.phase,"lobby");assert.equal(state.total,10);assert.equal(state.guest,audience==="guest");assert.equal(state.arena,expectedMode[mode].arena);assert.equal(state.racing,expectedMode[mode].racing);assert.equal(state.teamCount,mode==="classic"?3:mode==="tug"?2:0);
   assert.equal(await rpc(null,"room_kind",{code}),audience);
   // Class guest admission obeys existing PIN protection; guest sessions do not
   // create class membership, cannot spoof student IDs, and use seat token.
   const seat=await rpc(null,"join",{code,student:"0001",pin:audience==="class"?"123456":undefined,name:"Fixture learner",look});
   assert.equal(typeof seat,"string");const student=await rpc(null,"state",{code,token:seat});assert.equal(student.host,false);assert(student.mine);assert.equal(student.profile===null,audience==="guest");
   const saved=(await db.query("select quiz,roster,guest_room,players from desk_games where code=$1",[code])).rows[0];assert.deepEqual(saved.quiz.questions.map(q=>q.key[0]),keys);assert.deepEqual(saved.quiz.questions.map(q=>q.text),questions.map(q=>q.text));
   if(audience==="guest")assert.notEqual((await db.query("select players from desk_games where code=$1",[code])).rows[0].players[0].student,"0001");
   await page.getByRole("group",{name:"Play style"}).waitFor();
   assert.equal(await page.getByRole("button",{name:modeNames[mode],exact:true}).getAttribute("aria-pressed"),"true");
   if(mode==="tug")await page.screenshot({path:out+"/lobby-"+width+"-"+mode+"-"+audience+".png",fullPage:true});
   logs.push({width,mode,audience,total:state.total,phase:state.phase,teams:state.teamCount});
  }
  await context.close();
 }
 // Guest browser admission requires no class credentials.
 const guestCode=await rpc(userId,"host_unified",{quizId,classId:null,mode:"classic",teams:0});
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 await ctx.route("**/*",r=>[base,api,"data:","blob:"].some(p=>r.request().url().startsWith(p))?r.continue():r.abort());
 const guest=await ctx.newPage();await guest.goto(base+"/join?code="+guestCode);
 await guest.getByText("Guest room · no student ID or class PIN needed.",{exact:true}).waitFor();assert.equal(await guest.getByText("Class PIN",{exact:true}).count(),0);
 await guest.getByLabel("Nickname",{exact:true}).fill("Browser guest");await guest.getByRole("button",{name:"Join game",exact:true}).click();await guest.waitForURL(/\/room\/\d{7}\?student=1/);await ctx.close();
 // Real grading uses the canonical option IDs; unauthenticated host actions reject.
 let s=await rpc(userId,"state",{code:guestCode});assert.equal(s.phase,"lobby");
 const row=(await db.query("select players from desk_games where code=$1",[guestCode])).rows[0].players[0];
 await assert.rejects(rpc(null,"advance",{code:guestCode,token:row.token,idx:-1,phase:"lobby"}));
 await rpc(userId,"advance",{code:guestCode,idx:-1,phase:"lobby",countdown:false});
 await rpc(null,"answer",{code:guestCode,token:row.token,idx:0,answer:[keys[0]]});
 await rpc(userId,"advance",{code:guestCode,idx:0,phase:"open"});
 s=await rpc(userId,"state",{code:guestCode});assert.equal(s.board[0].last.correct,true);
 const beforeRewards=(await db.query("select student,xp,coins from desk_pins order by student")).rows;
 for(let i=1;i<10;i++){await rpc(userId,"advance",{code:guestCode,idx:i-1,phase:"reveal",countdown:false});await rpc(null,"answer",{code:guestCode,token:row.token,idx:i,answer:[keys[i]]});await rpc(userId,"advance",{code:guestCode,idx:i,phase:"open"});}
 await rpc(userId,"advance",{code:guestCode,idx:9,phase:"reveal"});
 const finished=await rpc(null,"state",{code:guestCode,token:row.token});assert.equal(finished.phase,"finished");assert.equal(finished.profile,null);assert.deepEqual((await db.query("select student,xp,coins from desk_pins order by student")).rows,beforeRewards);
 const anonProfile=await rpc(null,"progress",{code:guestCode,student:"0001",pin:"123456"});assert(anonProfile.error);
 assert.equal((await db.query("select count(*)::int n from quizzes where id=$1",[quizId])).rows[0].n,1);
 assert.equal((await db.query("select count(*)::int n from desk_docs where kind='quiz' and id=$1",[quizId])).rows[0].n,0,"No duplicate canonical quiz");
 assert.equal((await db.query("select count(*)::int n from desk_pins")).rows[0].n,2,"No guest credentials were created");
 await fs.writeFile(out+"/report.json",JSON.stringify(logs,null,2));console.log("PASS",logs.length,"host setup browser flows; guest join, SQL grading, owner checks, legacy classroom preserved");
} finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await db.end()}
