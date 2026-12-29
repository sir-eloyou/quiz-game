import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";
import {readFileSync} from "node:fs";
import {mkdir,writeFile} from "node:fs/promises";
import {fixture} from "./quest-fixture.mjs";
import {matchSchema} from "./room-tv.test.mjs";
const before=process.env.RACE_BASELINE==="1",root="http://127.0.0.1:3000";
const output="match-sound-evidence";await mkdir(output,{recursive:true});
const f=await fixture(),{db,sql,as,owner,reviewer,source,id,run}=f;
await db.exec("reset role");
await db.exec(sql("20261231120000_quest_matches"));await matchSchema(db,sql);
await db.exec(readFileSync("supabase/review/public_live_activity.sql","utf8"));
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
const make=async(muted,width=390)=>{const ctx=await browser.newContext({viewport:{width,height:width>1000?720:844}});
 await ctx.addInitScript(muted=>{
 localStorage.setItem("quiz-sound",muted?"off":"on");localStorage.setItem("quiz-music","off");
 const clips=new WeakMap();window.events=[];
 const read=Response.prototype.arrayBuffer;Response.prototype.arrayBuffer=async function(){const data=await read.call(this);const name=this.url.match(/\/audio\/([^/]+)\.mp3/)?.[1];if(name)clips.set(data,name);return data};
 const decode=AudioContext.prototype.decodeAudioData;AudioContext.prototype.decodeAudioData=async function(data,...rest){const sound=await decode.call(this,data,...rest);clips.set(sound,clips.get(data));return sound};
 for(const event of ["start","stop"]){const action=AudioBufferSourceNode.prototype[event];AudioBufferSourceNode.prototype[event]=function(...args){const result=action.apply(this,args);window.events.push([event,clips.get(this.buffer),performance.now(),this.loop]);return result}}
 },muted);
 await ctx.route("**/*",r=>r.request().url().startsWith(root)||r.request().url().startsWith("http://127.0.0.1:54321")||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
 return {ctx,p:await ctx.newPage()}};
const noEarly=async p=>{const events=await starts(p);assert(!events.some(c=>["correct","wrong","rise","reveal"].includes(c)),JSON.stringify(events))};
const answer=async(p,value)=>{await p.getByPlaceholder("Your answer").fill(value);await p.getByRole("button",{name:"Submit answer",exact:true}).click()};
try{
 for(const mode of ["classic","racing"]){
 const a=await make(true),b=await make(false),tv=await make(true,1280);
 for(const [v,name] of [[a,"Blue Comet"],[b,"Sunny Owl"]]){await v.p.goto(root+"/match?mode="+mode+"&group=0");await v.p.getByLabel("Nickname").fill(name);await v.p.getByRole("button",{name:"Find opponent",exact:true}).click();}
 await a.p.getByText("Spectator TV · Share link & QR",{exact:true}).click();await a.p.getByRole("button",{name:"Get TV link"}).click();await tv.p.goto(await a.p.getByLabel("Watch link").inputValue());
 await tv.p.getByRole("button",{name:"Game effects off",exact:true}).waitFor();assert(await tv.p.getByRole("button",{name:"Finale sound off",exact:true}).isVisible());
 await a.p.getByRole("button",{name:"I’m ready",exact:true}).click();await b.p.getByRole("button",{name:"I’m ready",exact:true}).click();
 await a.p.getByPlaceholder("Your answer").waitFor({timeout:15000});await b.p.getByPlaceholder("Your answer").waitFor({timeout:15000});
 await wait(b.p,"start");assert.deepEqual(await starts(a.p),[]);assert.deepEqual(await starts(tv.p),[]);
 await answer(a.p,"ice");await a.p.getByText("Answer locked · Waiting for results").waitFor();await noEarly(b.p);await noEarly(tv.p);
 await answer(b.p,"rain");await wait(b.p,"correct");if(mode==="racing")await wait(b.p,"rise");
 await a.p.getByRole("heading",{name:/\+0 points/}).waitFor({timeout:8000});await tv.p.locator(".tv-clock").getByText("Scores updated",{exact:true}).waitFor({timeout:8000});
 assert.deepEqual(await starts(a.p),[]);assert.deepEqual(await starts(tv.p),[]);
 // Explicit per-screen permission: no answer cue on the toggle, and no TV
 // change to the device/player persisted mute or independent finale setting.
 await tv.p.getByRole("button",{name:"Game effects off",exact:true}).click();
 await a.p.getByRole("button",{name:"Effects off",exact:true}).click();
 assert.equal(await tv.p.evaluate(()=>localStorage.getItem("quiz-sound")),"off");
 assert.equal(await a.p.evaluate(()=>localStorage.getItem("quiz-sound")),"on");
 assert(await tv.p.getByRole("button",{name:"Finale sound off",exact:true}).isVisible());
 await a.p.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:15000});await b.p.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:15000});await noEarly(a.p);await noEarly(tv.p);
 // TV intentionally does not replay a missed transition; observe its live second round before submitting.
 await tv.p.locator("header h1").getByText(/Round 2 \/ 2/).waitFor({timeout:10000});
 await tv.p.locator(".tv-clock").getByText(/Time left/).waitFor({timeout:10000});
 await noEarly(tv.p);
 await answer(a.p,"sun");await answer(b.p,"ice");
 await wait(a.p,"correct");await wait(b.p,"wrong");await wait(tv.p,"reveal");if(mode==="racing")await wait(tv.p,"rise");
 assert(!(await starts(tv.p)).some(c=>["correct","wrong"].includes(c)));
 await tv.p.getByRole("button",{name:"Game effects on",exact:true}).click();
 const mutedCount=(await starts(tv.p)).length;
 await a.p.locator('a[href="/match"]').filter({hasText:"Find another match"}).waitFor({timeout:18000});
 await tv.p.getByRole("region",{name:"Final scores ceremony"}).waitFor({timeout:18000});
 assert.equal((await starts(tv.p)).length,mutedCount);
 const result={mode,mutedThenEnabledPlayer:await a.p.evaluate(()=>window.events),enabledPlayer:await b.p.evaluate(()=>window.events),optionalTv:await tv.p.evaluate(()=>window.events)};
 await writeFile(output+"/"+mode+"-decoded-audio-events.json",JSON.stringify(result,null,2));
 await tv.p.screenshot({path:output+"/"+mode+"-tv-effects.png"});await a.p.screenshot({path:output+"/"+mode+"-player-effects.png"});
 for(const v of [a,b,tv])await v.ctx.close();
 console.log("PASS",mode,"actual decoded Web Audio starts, no early correctness, muted player/TV, opt-in, independent finale and persisted mute");
 }
 assert.deepEqual(requestError,[]);
}finally{await browser.close();await new Promise(r=>server.close(r));await db.close()}
