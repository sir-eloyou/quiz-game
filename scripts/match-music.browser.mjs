import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";
import {readFileSync} from "node:fs";
import {mkdir,writeFile} from "node:fs/promises";
import {fixture} from "./quest-fixture.mjs";
import {matchSchema} from "./room-tv.test.mjs";
const before=process.env.RACE_BASELINE==="1",root="http://127.0.0.1:3000";
const output="match-music-evidence";await mkdir(output,{recursive:true});
const f=await fixture(),{db,sql,as,owner,reviewer,source,id,run}=f;
await db.exec("reset role");
await db.exec(sql("20261231120000_quest_matches"));await matchSchema(db,sql);
await db.exec(readFileSync("supabase/review/public_live_activity.sql","utf8"));await db.exec(readFileSync("supabase/review/public_match_tug_wait.sql","utf8"));
source.questions.push({kind:"Type answer",text:"What lights the daytime sky?",key:["sun"],options:[],note:"secret second answer"});
await db.query("update desk_docs set data=$1 where owner=$2 and id=$3",[JSON.stringify(source),owner,id]);
await as(owner);const code=await f.share("pending");await as(reviewer);await run("approve",{code});await as();
let lastWatch=null,watchCalls=0,requestError=[];
const server=http.createServer(async(req,res)=>{
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Headers","*");res.setHeader("Access-Control-Allow-Methods","POST,GET,OPTIONS");res.setHeader("Content-Type","application/json");
 if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
 try{
 const path=new URL(req.url,"http://127.0.0.1:54321").pathname, name=path.split("/").at(-1);
 if(path==="/auth/v1/user"){res.writeHead(401);return res.end(JSON.stringify({message:"No session"}))}
 if(req.method!=="POST"||!path.startsWith("/rest/v1/rpc/"))throw Error("Unexpected "+path);
 let raw="";for await(const chunk of req)raw+=chunk;const data=JSON.parse(raw);
 let q,args;
 if(["quest_access","quest_match","quest_group","quest_live_activity"].includes(name)){q=name+"($1,$2::jsonb)";args=[data.op,JSON.stringify(data.args)];}
 else if(["quest_watch","quest_group_watch"].includes(name)){q=name+"($1::uuid)";args=[data.ticket_id]}
 else if(["quest_tv_link_display","quest_group_link_display"].includes(name)){q=name+"($1::uuid,$2::boolean,$3::boolean)";args=[data.player_token,data.enabled,data.display_question]}
 else throw Error("Unexpected RPC "+name);
 const v=(await db.query("select public."+q+" as value",args)).rows[0].value;
 if(["quest_watch","quest_group_watch"].includes(name)){lastWatch=v;watchCalls++}
 res.end(JSON.stringify(v));
 }catch(e){requestError.push(String(e));res.writeHead(400);res.end(JSON.stringify({message:String(e)}))}
});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({args:["--no-sandbox","--disable-webgl"]});
const starts=p=>p.evaluate(()=>window.events.filter(([kind])=>kind==="start").map(([,name])=>name));
const wait=async(p,name)=>{try{await p.waitForFunction(n=>window.events.some(([kind,clip])=>kind==="start"&&clip===n),name,{timeout:10000})}catch(e){throw Error("Expected decoded "+name+" on "+p.url()+"; actual "+JSON.stringify(await p.evaluate(()=>window.events)),{cause:e})}};
const make=async(muted,width=390,savedMusic=false)=>{const ctx=await browser.newContext({viewport:{width,height:width>1000?720:844}});
 let breakState=false;
 await ctx.addInitScript(({muted,savedMusic})=>{
 localStorage.setItem("quiz-sound",muted?"off":"on");if(savedMusic===null)localStorage.removeItem("quiz-music");else localStorage.setItem("quiz-music",savedMusic?"on":"off");
 const clips=new WeakMap();window.events=[];
 const read=Response.prototype.arrayBuffer;Response.prototype.arrayBuffer=async function(){const data=await read.call(this);const name=this.url.match(/\/audio\/([^/]+)\.mp3/)?.[1];if(name)clips.set(data,name);return data};
 const decode=AudioContext.prototype.decodeAudioData;AudioContext.prototype.decodeAudioData=async function(data,...rest){const sound=await decode.call(this,data,...rest);clips.set(sound,clips.get(data));return sound};
 for(const event of ["start","stop"]){const action=AudioBufferSourceNode.prototype[event];AudioBufferSourceNode.prototype[event]=function(...args){const result=action.apply(this,args);window.events.push([event,clips.get(this.buffer),performance.now(),this.loop]);return result}}
 },{muted,savedMusic});
 await ctx.route("**/*",r=>{const req=r.request(),url=req.url();if(breakState&&url.includes("/rest/v1/rpc/quest_match")&&req.method()==="POST"&&req.postDataJSON().op==="state"){breakState=false;return r.fulfill({status:503,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"application/json"},json:{message:"Synthetic interrupted connection"}})}return url.startsWith(root)||url.startsWith("http://127.0.0.1:54321")||url.startsWith("data:")||url.startsWith("blob:")?r.continue():r.abort()});
 return {ctx,p:await ctx.newPage(),interrupt:()=>{breakState=true}}};
const events=(p)=>p.evaluate(()=>window.events);
const loops=async(p,kind)=>(await events(p)).filter(([k,n,,isLoop])=>k===kind&&n==="loop"&&isLoop);
const waitLoops=async(p,kind,n)=>{await p.waitForFunction(([k,n])=>window.events.filter(([t,c,,loop])=>t===k&&c==="loop"&&loop).length>=n,[kind,n],{timeout:12000});};
const active=async(p)=>(await loops(p,"start")).length-(await loops(p,"stop")).length;
const mb=(p,on)=>p.locator(".match-head-actions").getByRole("button",{name:new RegExp("Music "+(on?"on":"off"))});
const tb=(p,on)=>p.getByRole("button",{name:new RegExp("Game music "+(on?"on":"off"))});
const answer=async(p,value)=>{await p.getByPlaceholder("Your answer").fill(value);await p.getByRole("button",{name:"Submit answer",exact:true}).click()};
try{
 for(const mode of ["classic","racing","tug"]){
  const a=await make(false,390,mode==="classic"?null:true),b=await make(true),tv=await make(true,1280);
  for(const [v,name] of [[a,"Blue Comet"],[b,"Sunny Owl"]]){await v.p.goto(root+"/match?mode="+mode+"&group=0");await v.p.getByLabel("Nickname").waitFor({timeout:15000});}
  // Saved on is not autoplay permission. No loop until a real pointer/keyboard gesture.
  assert.equal((await loops(a.p,"start")).length,0);await a.p.getByLabel("Nickname").click();
  if(mode==="classic"){await a.p.waitForTimeout(250);assert.equal(await active(a.p),0,"first-time default requires deliberate join/ready, not nickname click");}else await waitLoops(a.p,"start",1);
  assert.equal((await loops(b.p,"start")).length,0);
  for(const [v,name] of [[a,"Blue Comet"],[b,"Sunny Owl"]]){await v.p.getByLabel("Nickname").fill(name);await v.p.getByRole("button",{name:"Find opponent",exact:true}).click();}
  await waitLoops(a.p,"start",1);assert.equal(await active(a.p),1);if(mode==="classic")assert.equal(await a.p.evaluate(()=>localStorage.getItem("quiz-music")),null,"automatic default does not write explicit classroom preference");
  await a.p.getByText("Spectator TV · Share link & QR",{exact:true}).click();await a.p.getByRole("button",{name:"Get TV link"}).click();await tv.p.goto(await a.p.getByLabel("Watch link").inputValue());
  await tb(tv.p,false).waitFor();assert.equal((await loops(tv.p,"start")).length,0);
  await tb(tv.p,false).click();await waitLoops(tv.p,"start",1);assert.equal(await active(tv.p),1);
  // TV music preference is separate from both TV effects/finale and device player prefs.
  assert.equal(await tv.p.evaluate(()=>localStorage.getItem("quiz-music")),"off");assert(await tv.p.getByRole("button",{name:"Game effects off",exact:true}).isVisible());assert(await tv.p.getByRole("button",{name:"Finale sound off",exact:true}).isVisible());
  if(mode==="classic"){await mb(a.p,true).click();await waitLoops(a.p,"stop",1);assert.equal(await a.p.evaluate(()=>localStorage.getItem("quiz-music")),"off");}
  await a.p.getByRole("button",{name:"I’m ready",exact:true}).click();await b.p.getByRole("button",{name:"I’m ready",exact:true}).click();
  await a.p.getByPlaceholder("Your answer").waitFor({timeout:15000});await b.p.getByPlaceholder("Your answer").waitFor({timeout:15000});await tv.p.locator(".tv-clock").getByText(/Time left/).waitFor({timeout:12000});
  assert.equal((await loops(a.p,"start")).length,1);assert.equal((await loops(tv.p,"start")).length,1);
  if(mode==="classic"){
   assert.equal(await active(a.p),0,"explicit OFF stayed off across ready");assert(await mb(a.p,false).isVisible());assert.equal(await a.p.evaluate(()=>localStorage.getItem("quiz-music")),"off");assert(await a.p.getByRole("button",{name:"Effects on",exact:true}).isVisible());
   await mb(a.p,false).click();await waitLoops(a.p,"start",2);assert.equal(await active(a.p),1);
   // Emulate normal hidden-page notification without changing production app state.
   await a.p.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"))});await waitLoops(a.p,"stop",2);assert.equal(await active(a.p),0);
   await a.p.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,value:false});document.dispatchEvent(new Event("visibilitychange"))});await waitLoops(a.p,"start",3);assert.equal(await active(a.p),1);
   a.interrupt();await waitLoops(a.p,"stop",3);await waitLoops(a.p,"start",4);assert.equal(await active(a.p),1);
  }
  assert.equal(await b.p.evaluate(()=>localStorage.getItem("quiz-music")),"off");assert.equal((await loops(b.p,"start")).length,0,"previous saved OFF remains silent after join and ready");
  const beforeA=(await loops(a.p,"start")).length,beforeTV=(await loops(tv.p,"start")).length;
  await answer(a.p,"rain");await answer(b.p,"ice");await tv.p.locator(".tv-clock").getByText("Scores updated",{exact:true}).waitFor({timeout:10000});
  assert.equal((await loops(a.p,"start")).length,beforeA);assert.equal((await loops(tv.p,"start")).length,beforeTV);
  assert.equal((await loops(b.p,"start")).length,0);
  await a.p.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:15000});await b.p.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:15000});
  await tv.p.locator("header h1").filter({hasText:/Round 2 \/ 2/}).waitFor({timeout:10000});await tv.p.locator(".tv-clock").getByText(/Time left/).waitFor({timeout:10000});
  assert.equal((await loops(a.p,"start")).length,beforeA);assert.equal((await loops(tv.p,"start")).length,beforeTV);
  await a.p.screenshot({path:output+"/"+mode+"-player-music.png"});await tv.p.screenshot({path:output+"/"+mode+"-tv-music.png"});
  assert(await a.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert(await tv.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // On TV optional mute stops loop; enabling it again is exactly one source.
  await tb(tv.p,true).click();await waitLoops(tv.p,"stop",beforeTV);assert.equal(await active(tv.p),0);await tb(tv.p,false).click();await waitLoops(tv.p,"start",beforeTV+1);assert.equal(await active(tv.p),1);
  await answer(a.p,"sun");await answer(b.p,"ice");await tv.p.getByRole("region",{name:"Final scores ceremony"}).waitFor({timeout:20000});
  await waitLoops(a.p,"stop",beforeA);await waitLoops(tv.p,"stop",beforeTV+1);assert.equal(await active(a.p),0);assert.equal(await active(tv.p),0);
  assert(!(await starts(tv.p)).some(c=>["correct","wrong"].includes(c)),"TV never hears a private answer cue");
  await writeFile(output+"/"+mode+"-decoded-music-events.json",JSON.stringify({mode,player:await events(a.p),mutedPlayer:await events(b.p),tv:await events(tv.p)},null,2));
  console.log("PASS "+mode+" existing decoded loop, no autoplay, stable across round phases, optional independent TV, stop before finale"+(mode==="classic"?", mute/visibility/reconnect":""));
  await a.ctx.close();await b.ctx.close();await tv.ctx.close();
 }
 assert.equal(requestError.length,0,requestError.join("\n"));
}finally{await browser.close();await new Promise(r=>server.close(r));await db.close();}
