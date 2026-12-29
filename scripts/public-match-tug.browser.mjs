import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";
import {readFileSync} from "node:fs";
import {mkdir,rename} from "node:fs/promises";
import {fixture} from "./quest-fixture.mjs";
import {matchSchema} from "./room-tv.test.mjs";
const before=process.env.RACE_BASELINE==="1",root="http://127.0.0.1:3000";
const output="match-tug-evidence";await mkdir(output,{recursive:true});
const f=await fixture(),{db,sql,as,owner,reviewer,source,id,run}=f;
await db.exec("reset role");
await db.exec(sql("20261231120000_quest_matches"));await matchSchema(db,sql);
await db.exec(readFileSync("supabase/review/public_live_activity.sql","utf8"));
await db.exec(readFileSync("supabase/review/public_match_tug_wait.sql","utf8"));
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
const capture=async(p,name,fullPage=false)=>p.screenshot({path:output+"/"+name+".png",fullPage,timeout:15000});
const make=async(name,viewport,record=false)=>{const ctx=await browser.newContext({viewport,...(record?{recordVideo:{dir:output+"/videos/"+name,size:viewport}}:{})});const p=await ctx.newPage();await ctx.route("**/*",r=>r.request().url().startsWith(root)||r.request().url().startsWith("http://127.0.0.1:54321")||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());return {ctx,p,name}};
const close=async(v)=>{const video=v.p.video();await v.ctx.close();if(video)await rename(await video.path(),output+"/videos/"+v.name+".webm")};
const answer=async(p,value)=>{await p.getByPlaceholder("Your answer").fill(value);await p.getByRole("button",{name:"Submit answer",exact:true}).click()};
const fit=async(p)=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
try{
 for(const group of [false,true]){
 const kind=group?"group":"duel",names=group?["Blue Comet","Sunny Owl","Mint Fox"]:["Blue Comet","Sunny Owl"];
 const views=group?[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]:[{width:390,height:844},{width:1024,height:768}];
 const clients=[];for(let i=0;i<names.length;i++)clients.push(await make(kind+"-player-"+i,views[i],i===0));
 for(let i=0;i<clients.length;i++){const p=clients[i].p;await p.goto(root+"/match?mode=tug&group="+(group?1:0));await p.getByRole("button",{name:"Tug of War · 30s",exact:true}).waitFor();assert.equal(await p.getByRole("button",{name:"Tug of War · 30s",exact:true}).getAttribute("aria-pressed"),"true");await p.getByLabel("Nickname").fill(names[i]);await p.getByRole("button",{name:group?"Find group":"Find opponent",exact:true}).click();}
 const first=clients[0].p;
 await first.getByRole("button",{name:"I’m ready",exact:true}).waitFor();
 const status=await first.locator(".duel [role=status]").first().innerText();assert(/5[0-9]s|60s/.test(status),status);
 await first.getByText("Spectator TV · Share link & QR",{exact:true}).click();await first.getByLabel(/Show current question text on TV/).check();await first.getByRole("button",{name:"Get TV link"}).click();
 const tv=await make(kind+"-tv",{width:1280,height:720},true);await tv.p.goto(await first.getByLabel("Watch link").inputValue());
 await capture(first,kind+"-waiting",true);
 for(const v of clients)await v.p.getByRole("button",{name:"I’m ready",exact:true}).click();
 const start=Date.now();await Promise.all(clients.map(v=>v.p.getByPlaceholder("Your answer").waitFor({timeout:12000})));assert(Date.now()-start<12000,"All-ready begins immediately, not forced 60s");
 for(let i=0;i<clients.length;i++){const p=clients[i].p;await p.getByRole("region",{name:"Live Tug of War action"}).waitFor();assert(await p.getByText("You are Team "+(i%2?"Tide":"Blaze"),{exact:true}).isVisible());assert.equal(await p.locator(".public-tug-board").getAttribute("data-marker"),"50.00");await fit(p);}
 await tv.p.getByText("What falls from clouds?",{exact:true}).waitFor({timeout:12000});await tv.p.getByRole("region",{name:"Live Tug of War action"}).waitFor();await fit(tv.p);
 assert.deepEqual(lastWatch.action.sides.map(s=>s.hits),[0,0]);assert.deepEqual(lastWatch.action.sides.map(s=>s.players),group?[2,1]:[1,1]);
 await Promise.all([capture(tv.p,kind+"-tv-active"),capture(first,kind+"-mobile-active",true)]);
 await answer(first,"rain");await first.getByText("Answer locked · Waiting for results").waitFor();assert.deepEqual(lastWatch.action.sides.map(s=>s.hits),[0,0]);assert(!JSON.stringify(lastWatch).includes("rain"));
 await Promise.all(clients.slice(1).map((v,i)=>answer(v.p,i===0?"ice":"rain")));
 await tv.p.getByText("ROUND REVEALED",{exact:true}).waitFor({timeout:12000});assert.deepEqual(lastWatch.action.sides.map(s=>s.hits),group?[2,0]:[1,0]);
 await first.locator(".public-tug-board[data-phase=reveal]").waitFor();assert(Number(await first.locator(".public-tug-board").getAttribute("data-marker"))<50);
 await Promise.all([...clients,tv].map(v=>capture(v.p,v.name+"-reveal")));
 await Promise.all(clients.map(v=>v.p.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:18000})));await tv.p.getByText("What lights the daytime sky?",{exact:true}).waitFor({timeout:12000});
 await Promise.all(clients.map((v,i)=>answer(v.p,i===0?"sun":"ice")));
 await tv.p.getByText("ROUND REVEALED",{exact:true}).waitFor({timeout:15000});assert.deepEqual(lastWatch.action.sides.map(s=>s.hits),group?[3,0]:[2,0]);
 await tv.p.getByRole("region",{name:"Final scores ceremony"}).waitFor({timeout:18000});await first.getByRole("region",{name:"Final scores ceremony"}).waitFor({timeout:18000});
 await Promise.all([capture(tv.p,kind+"-tv-finale"),capture(first,kind+"-mobile-finale")]);
 await first.getByRole("heading",{name:"Team Blaze wins!",exact:true}).waitFor({timeout:15000});assert(!JSON.stringify(lastWatch).includes("secret"));
 for(const v of [...clients,tv])await close(v);
 console.log("PASS actual",kind,"Tug mode, 60s ready max, immediate all-ready, balanced teams, active+revealed rope, hidden answers, finish and podium");
 }
 assert.deepEqual(requestError,[]);
}finally{await browser.close();await new Promise(r=>server.close(r));await db.close()}
