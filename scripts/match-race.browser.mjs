import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";
import {readFileSync} from "node:fs";
import {mkdir,rename} from "node:fs/promises";
import {fixture} from "./quest-fixture.mjs";
import {matchSchema} from "./room-tv.test.mjs";
const before=process.env.RACE_BASELINE==="1",root="http://127.0.0.1:3000";
const output="match-race-evidence";await mkdir(output,{recursive:true});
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
const browser=await chromium.launch({args:["--no-sandbox"]});
const wait=async(p,selector)=>p.locator(selector).waitFor({timeout:18000});
async function create(name,viewport,group,record=false){
 const ctx=await browser.newContext({viewport,reducedMotion:"no-preference",...(record?{recordVideo:{dir:output+"/videos/"+name,size:viewport}}:{})});
 const page=await ctx.newPage();
 await page.addInitScript(()=>{window.raceFrames=[];new MutationObserver(()=>{const el=document.querySelector("[data-public-match=true]");if(!el)return;let value={round:el.dataset.round,stage:el.dataset.playbackState,positions:[...el.querySelectorAll(".race-window")].map(x=>[x.getAttribute("aria-label"),x.dataset.position]),scoreboard:document.querySelector(".match-race-leaderboard")?.textContent};let last=window.raceFrames.at(-1);if(JSON.stringify(value)!==JSON.stringify(last))window.raceFrames.push(value)}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["data-position","data-playback-state"]})});
 await ctx.route("**/*",r=>r.request().url().startsWith(root)||r.request().url().startsWith("http://127.0.0.1:54321")||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
 return {ctx,page,name,viewport};
}
const capture=async(p,name)=>p.screenshot({path:output+"/"+name+".png",fullPage:!name.startsWith("group-"),animations:"disabled",timeout:15000});
const privateAbsent=async(p)=>{const s=await p.locator("body").innerText();assert(!/secret second answer|secret|PRIVATE_KEY/i.test(s));assert(!/\b(?:rain|ice|sun)\b/i.test(s),"TV must not show answers");};
const fit=async(p)=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
const geometry=async(p)=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll(".match-race-lane .road")].flatMap(road=>{const hero=road.querySelector(".race-hero");if(!hero)return ["no hero"];const a=road.getBoundingClientRect(),b=hero.getBoundingClientRect();return b.left<a.left-2||b.right>a.right+2||b.top<a.top-2||b.bottom>a.bottom+2?["clipped racer"]:[]})),[]);
async function answer(p,value){await p.getByPlaceholder("Your answer").fill(value);await p.getByRole("button",{name:"Submit answer",exact:true}).click();}
async function close(v){const video=v.page.video();await v.ctx.close();if(video)await rename(await video.path(),output+"/videos/"+v.name+".webm")}
try{
 for(const group of [false,true]){
 const kind=group?"group":"duel",names=group?["Blue Comet","Sunny Owl","Mint Fox"]:["Blue Comet","Sunny Owl"];
 const displays=group?[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]:[{width:390,height:844},{width:1024,height:768}];
 const clients=[];for(let i=0;i<names.length;i++)clients.push(await create(kind+"-player-"+i,displays[i],group,!before&&i===0));
 for(let i=0;i<clients.length;i++){const p=clients[i].page;await p.goto(root+"/match?mode=racing&group="+(group?1:0));await p.getByLabel("Nickname").fill(names[i]);await p.getByRole("button",{name:group?"Find group":"Find opponent",exact:true}).click();}
 const first=clients[0].page;
 await first.getByText("Spectator TV · Share link & QR",{exact:true}).click();
 await first.getByLabel(/Show current question text on TV/).check();
 await first.getByRole("button",{name:"Get TV link"}).click();
 const link=await first.getByLabel("Watch link").inputValue();
 assert(link.startsWith(root+"/watch#"+(group?"group:":"")));
 const tv=await create(kind+"-tv",{width:1280,height:720},group,!before);
 await tv.page.goto(link);await tv.page.locator(".match-board").waitFor({timeout:18000});
 for(const p of clients.map(x=>x.page))await p.getByRole("button",{name:"I’m ready",exact:true}).click();
 for(const v of clients)await v.page.getByPlaceholder("Your answer").waitFor({timeout:35000});
 await tv.page.getByText("What falls from clouds?",{exact:true}).waitFor({timeout:12000});
 if(!before){await wait(tv.page,"[data-public-match=true]");for(const v of clients)await wait(v.page,"[data-public-match=true]");for(const v of [...clients,tv]){assert.equal(await v.page.locator("[data-public-match=true]").getAttribute("data-playback-state"),"settled");await fit(v.page);await geometry(v.page);}}
 // Keep the real 20s group answer deadline: rendering four full-page 3D screenshots before submitting can consume it on CI. Capture the actual TV immediately; client reveal views and full 1v1 active views below prove parity.
 await Promise.all((group?[tv]:[...clients,tv]).map(v=>capture(v.page,v.name+(before?"-baseline":"")+"-question-active")));
 await answer(first,"ice");
 await first.getByText("Answer locked · Waiting for results").waitFor();
 // Another player's still-unreleased answer must not move any racer or expose a key.
 assert(lastWatch?.players.every(p=>p.score===0));assert.equal(lastWatch?.mode,"racing");
 assert(!JSON.stringify(lastWatch).includes("rain"));assert(!JSON.stringify(lastWatch).includes("secret"));await privateAbsent(tv.page);
 await Promise.all(clients.slice(1).map(v=>answer(v.page,"rain")));
 await first.getByRole("heading",{name:/\+0 points/}).waitFor({timeout:12000});
 await tv.page.getByText("ROUND REVEALED",{exact:true}).waitFor({timeout:12000});
 if(before){
   assert.equal(await tv.page.locator(".race-window").count(),0);assert(await tv.page.locator(".match-board").isVisible());
   for(const v of clients)assert.equal(await v.page.locator(".race-window").count(),0);
   if(group)assert(await first.locator(".match-board").isVisible());else assert((await first.locator("progress").count())>0);
   await Promise.all([capture(first,kind+"-baseline-player"),capture(tv.page,kind+"-baseline-tv")]);
 }else{
   for(const v of [...clients,tv])await wait(v.page,"[data-public-match=true]");
   // Confirm movement observed on every real Match client and TV; duplicate
   // server polls retain previous positions, not restart the lap.
   await Promise.all([...clients,tv].map(v=>v.page.waitForFunction(()=>window.raceFrames.some(f=>f.round==="1"&&f.stage==="moving"),null,{timeout:6000})));
   await Promise.all([...clients,tv].map(v=>capture(v.page,v.name+"-reveal")));
   for(const v of [...clients,tv]){const frames=await v.page.evaluate(()=>window.raceFrames.filter(f=>f.round==="1"));assert(frames.some(f=>f.stage==="waiting"));assert(frames.some(f=>f.stage==="moving"&&f.positions.some(p=>Number(p[1])>0)));await fit(v.page);await geometry(v.page);}
   assert(await tv.page.locator(".match-race-leaderboard").isVisible());
 }
 await privateAbsent(tv.page);
 // Natural server timer, no synthetic phase advance. Advance to second actual question.
 for(const v of clients)await v.page.getByPlaceholder("Your answer").waitFor({timeout:18000});
 for(const v of clients)await v.page.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:10000});
 await tv.page.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:12000});
 if(!before){for(const v of [...clients,tv]){await wait(v.page,"[data-public-match=true]");assert.equal(await v.page.locator("[data-public-match=true]").getAttribute("data-playback-state"),"settled");assert(await v.page.locator(".match-race-track .race-window").evaluateAll(roads=>roads.some(r=>Number(r.dataset.position)>0)));}await Promise.all((group?[tv]:[...clients,tv]).map(v=>capture(v.page,v.name+"-round2-active")));}
 await Promise.all(clients.map((v,i)=>answer(v.page,i===0?"sun":"ice")));
 await tv.page.getByText("ROUND REVEALED",{exact:true}).waitFor({timeout:12000});
 // A TV joining mid-round receives authoritative released scores but has no
 // observed prior snapshot, so must not replay made-up movement.
 if(!before){const late=await create(kind+"-late-tv",{width:1280,height:720},group,false);await late.page.goto(link);await wait(late.page,"[data-public-match=true]");assert.equal(await late.page.locator("[data-public-match=true]").getAttribute("data-playback-state"),"settled");await privateAbsent(late.page);await close(late);}
 for(const v of clients)await v.page.locator('a[href="/match"]').filter({hasText:"Find another match"}).waitFor({timeout:18000});
 if(!before){await tv.page.getByRole("region",{name:"Final scores ceremony"}).waitFor({timeout:18000});await capture(tv.page,kind+"-tv-finale");for(const v of clients)await v.page.locator("[data-public-match=true] h2").filter({hasText:"Finish line"}).waitFor({timeout:12000});}
 assert(watchCalls>1);assert(lastWatch?.players.some(p=>p.score>0));await privateAbsent(tv.page);
 for(const v of [...clients,tv])await close(v);
 console.log("PASS",kind,before?"baseline reproduced ordinary leaderboard/progress only":"actual SQL RPC Find Match race, released scores, second round, final and late TV");
 }
 assert.deepEqual(requestError,[]);
}finally{await browser.close();await new Promise(r=>server.close(r));await db.close();}
