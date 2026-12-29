import { chromium } from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const linkId="11111111-1111-4111-8111-111111111111",seatId="22222222-2222-4222-8222-222222222222",code="1234567",wrong="7654321",guest="8888888";
const preview={eligible:true,linkId,roomCode:code,className:"Cedar Lake Science · Grade 6",studentName:"Sample Student"};
const state={title:"Synthetic classroom quiz",total:1,phase:"lobby",idx:-1,left:0,q:null,board:[{id:seatId,name:"Sample Student",score:0,previous:0,streak:0,answered:false,look:{characterId:"fox",color:"blue",item:"none"}}],mine:seatId,host:false,teamCount:0,racing:false,guest:false,profile:{xp:120,coins:45,unlocked:[]}};
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("linked-room-preview",{recursive:true});const browser=await chromium.launch({headless:true});let checks=0;
const ensure=(x,m)=>{assert.ok(x,m);checks++};
const visible=async loc=>{await loc.first().waitFor({state:"visible",timeout:15000});checks++};
async function fixture(width,signed=true){
 const ctx=await browser.newContext({viewport:{width,height:Math.max(800,width>900?900:800)}});const calls=[];let revoked=false;
 await ctx.route("**/*",async r=>{
  const url=r.request().url();
  if(url.startsWith(mock+"/rest/v1/rpc/quest_linked_room")||url.startsWith(mock+"/rest/v1/rpc/classroom")||url.startsWith(mock+"/rest/v1/rpc/quest_student_identity")){
   const cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
   const {op,args}=r.request().postDataJSON();calls.push({api:url.split("/").at(-1),op,args});let data;
   if(url.endsWith("/classroom")&&op==="room_kind")data=args.code===guest?"guest":"class";
   else if(url.endsWith("/quest_student_identity")&&op==="mine")data={classes:[{id:linkId,className:preview.className,studentName:preview.studentName,verifiedAt:"2026-12-29T10:00:00Z"}]};
   else if(url.endsWith("/quest_student_identity")&&op==="teacher_classes")data={classes:[]};
   else if(url.endsWith("/quest_linked_room")&&op==="preview")data=args.code===code&&(!args.linkId||args.linkId===linkId)?preview:{error:"Linked classroom access unavailable. Check the room code or use Student ID and PIN."};
   else if(url.endsWith("/quest_linked_room")&&op==="join")data={ok:true,linkId,seatId};
   else if(url.endsWith("/quest_linked_room")&&op==="state")data=revoked?{error:"Linked classroom access unavailable. Check the room code or use Student ID and PIN."}:state;
   else data={error:"Unmodeled synthetic request"};
   return r.fulfill({status:200,headers:cors,body:JSON.stringify(data)});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return r.continue();
  return r.abort();
 });
 if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 const page=await ctx.newPage();return {ctx,page,calls,revoke:()=>{revoked=true}};
}
try{
 for(const width of [320,390,768,1024,1366]){
  const {ctx,page,calls}=await fixture(width,true);await page.goto(base+"/join?code="+code+"&link="+linkId);
  await visible(page.getByRole("region",{name:"Verified linked student"}));await visible(page.getByText(preview.className));
  ensure(await page.getByLabel("Nickname").inputValue()==="Sample Student","nickname recognized");
  ensure(await page.getByLabel("Student ID",{exact:true}).count()===0,"linked student not asked ID");ensure(await page.getByLabel("Class PIN",{exact:true}).count()===0,"linked student not asked PIN");
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"responsive no overflow "+width);
  await page.screenshot({path:"linked-room-preview/verified-"+width+".png",fullPage:true});
  await ctx.close();
 }
 for(const width of [390,1366]){
  const {ctx,page}=await fixture(width,true);await page.goto(base+"/join?code="+wrong+"&link="+linkId);
  await visible(page.getByText("This room is not verified for your selected class."));ensure(await page.getByLabel("Class PIN",{exact:true}).count()===0,"explicit manual fallback");
  await page.screenshot({path:"linked-room-preview/denied-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Use ID & PIN"}).click();await visible(page.getByLabel("Class PIN",{exact:true}));await visible(page.getByLabel("Student ID",{exact:true}));
  if(width===390)await page.screenshot({path:"linked-room-preview/legacy-fallback-390.png",fullPage:true});await ctx.close();
 }
 const f=await fixture(390,true);await f.page.goto(base+"/my-classes");await visible(f.page.getByRole("link",{name:"Join class game",exact:false}));await f.page.screenshot({path:"linked-room-preview/my-classes-390.png",fullPage:true});
 await f.page.getByRole("link",{name:"Join class game",exact:false}).click();await visible(f.page.getByText("Selected from My Classes",{exact:false}));await f.page.getByLabel("Join code").fill(code);
 await visible(f.page.getByRole("region",{name:"Verified linked student"}));
 await f.page.getByRole("button",{name:"Join game",exact:true}).click();
 await f.page.waitForURL("**/room/"+code+"?student=1",{timeout:15000});await visible(f.page.getByText("Synthetic classroom quiz",{exact:false}));
 const join=f.calls.find(x=>x.api==="quest_linked_room"&&x.op==="join");
 ensure(join?.args.linkId===linkId&&!('student' in join.args)&&!('pin' in join.args)&&!('token' in join.args),"account join payload no ID/PIN/bearer");
 await f.page.waitForFunction(()=>true);ensure(f.calls.some(x=>x.api==="quest_linked_room"&&x.op==="state"&&x.args.linkId===linkId&&!('token' in x.args)),"account state route no bearer");
 ensure(await f.page.evaluate(c=>sessionStorage.getItem("seat:"+c)===null&&JSON.stringify(sessionStorage).includes("quiz.linked-room.v1:"+c),code),"linked seat marker but no stored bearer");
 f.revoke();await visible(f.page.getByText("Seat unavailable. Rejoin the game.",{exact:false}));ensure(await f.page.evaluate(c=>sessionStorage.getItem("quiz.linked-room.v1:"+c)===null,code),"revocation clears linked storage");await f.ctx.close();
 const a=await fixture(390,false);await a.page.goto(base+"/join?code="+code);await visible(a.page.getByLabel("Student ID",{exact:true}));await visible(a.page.getByLabel("Class PIN",{exact:true}));ensure(a.calls.every(x=>x.api!=="quest_linked_room"),"anonymous legacy never queries linked RPC");await a.ctx.close();
 const g=await fixture(390,true);await g.page.goto(base+"/join?code="+guest);await visible(g.page.getByText("Guest room · no student ID or class PIN needed."));ensure(await g.page.getByLabel("Class PIN",{exact:true}).count()===0,"guest route remains separate");ensure(g.calls.every(x=>x.api!=="quest_linked_room"),"guest never queries linked RPC");await g.ctx.close();
 const c=await fixture(390,true);await c.page.goto(base+"/join?code=123456");await visible(c.page.getByRole("heading",{name:"Join a game"}));ensure(await c.page.getByLabel("Class PIN",{exact:true}).count()===0,"6-digit classic remains separate");ensure(c.calls.every(x=>x.api!=="quest_linked_room"),"classic never queries linked RPC");await c.ctx.close();
 console.log("PASS "+checks+" built-app synthetic checks: My Classes selection, verified/denied room across viewports, explicit legacy fallback, no repeated ID/PIN, join/state no bearer payload or storage, revocation clears marker, guest and classic unchanged.");
}finally{await browser.close();await new Promise(r=>server.close(r))}
