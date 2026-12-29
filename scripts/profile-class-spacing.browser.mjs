import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue,setPopulated,ownerId} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
const first={id:a,className:"Cedar Lake Science",studentName:"Synthetic private name",verifiedAt:"2026-12-29T09:00:00Z"},second={id:b,className:"Maple History",studentName:"Another private name",verifiedAt:"2026-12-29T09:00:00Z"};
const card={className:first.className,studentName:first.studentName,xp:600,coins:95,unlocked:["dragon"],look:{characterId:"dragon",color:"teal",item:"halo",outfit:"armor",hair:"tails"},day:"2026-12-29",daily:{finish:1,correct:5,streak:3},claims:{},gear:{pet:"puff",gear:"orbit"},inventory:["puff","orbit"],seasons:[],history:[]};
const secondCard={...card,className:second.className,studentName:second.studentName,xp:110,unlocked:[],look:{characterId:"ot-deborah",color:"blue",item:"none"},gear:{pet:"ember",outfit:"mantle"},inventory:["ember","mantle"]};
setPopulated(true);await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("profile-spacing-preview",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
let checks=0;const ensure=(x,m)=>{assert.ok(x,m);checks++};
async function visible(loc){await loc.first().waitFor({state:"visible",timeout:22000});checks++}
async function fixture(width,{multi=false,signed=true,empty=false,noLook=false,broken=false}={}){
 const ctx=await browser.newContext({viewport:{width,height:width>1000?900:850}});let calls=[],revoked=false,current=structuredClone(card);
 if(noLook)current.look=null;
 await ctx.route("**/*",async route=>{
  const req=route.request(),url=req.url();
  if(url.startsWith(mock+"/rest/v1/rpc/quest_student_identity")||url.startsWith(mock+"/rest/v1/rpc/quest_linked_rewards")||url.startsWith(mock+"/rest/v1/rpc/quest_public_rewards")){
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   const {op,args}=req.postDataJSON(),api=url.split("/").at(-1);calls.push({api,op,args});let data;
   if(api==="quest_student_identity"&&op==="mine")data={classes:revoked||empty?[]:multi?[first,second]:[first]};
   else if(api==="quest_student_identity"&&op==="teacher_classes")data={classes:[]};
   else if(api==="quest_linked_rewards"&&op==="read")data=broken||revoked?{error:"Linked class rewards unavailable"}:args.linkId===a?current:args.linkId===b&&multi?secondCard:{error:"Denied"};
   else if(api==="quest_public_rewards"&&op==="read"&&Object.keys(args).length===0)data={xp:140,coins:35,unlocked:[],equipped:"fox",dailyEarned:1,dailyCap:6,lastAward:null,day:"2026-12-29"};
   else throw Error("Unexpected write or other RPC "+op);
   return route.fulfill({status:200,headers,json:data});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return route.continue();return route.abort();
 });
 if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 const page=await ctx.newPage();return {ctx,page,calls,revoke:()=>{revoked=true},addClass:()=>{multi=true},changePet:()=>{current={...current,gear:{pet:"ember",gear:"orbit"},inventory:["ember","orbit"]}}};
}

try{
 for(const w of [320,390,768,1366]){
  for(const empty of [true,false]){
   const f=await fixture(w,{empty});
   const p=f.page,rewards=p.locator(".pf-rewards");
   await p.goto(base+"/profile");
   await visible(rewards.getByText(empty?/No linked classes yet/:/Verified class/));
   await visible(p.getByText("140 Public XP · 35 Public Coins · Separate from class rewards",{exact:true}));
   const gaps=await rewards.evaluate(el=>{
    const rect=s=>el.querySelector(s).getBoundingClientRect(); 
    const intro=rect(":scope > p"),first=rect(".pf-reward-links > a:first-child"),last=rect(".pf-reward-links > a:last-child"),manage=rect(":scope > .pf-action"),legacy=rect(":scope > .pf-legacy");
    return {intro:first.top-intro.bottom,above:manage.top-last.bottom,below:legacy.top-manage.bottom,height:manage.height,width:manage.width};
   });
   for(const k of ["intro","above","below"])ensure(gaps[k]>=12&&gaps[k]<=16,"Vertical rhythm "+k+" at "+w+": "+JSON.stringify(gaps));
   ensure(gaps.height>=46,"maintain touch target");
   ensure(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"profile fits viewport");
   const button=rewards.getByRole("link",{name:"My Classes · Manage linked accounts →"});
   ensure(await button.getAttribute("href")==="/my-classes","same management destination");
   ensure(await rewards.getByText(/Synthetic private name/).count()===0,"no private roster name displayed");
   await rewards.screenshot({path:"profile-spacing-preview/class-rewards-"+(empty?"unlinked":"linked")+"-"+w+".png"});
   await p.screenshot({path:"profile-spacing-preview/profile-"+(empty?"unlinked":"linked")+"-"+w+".png",fullPage:true});
   await button.click();
   await p.waitForURL("**/my-classes");
   await visible(p.getByRole("heading",{name:"My classes",exact:true}));
   await p.getByRole("button",{name:/Link a class/}).waitFor({state:"visible"});
   ensure(f.calls.every(c=>c.op==="read"||c.op==="mine"||c.op==="teacher_classes"),"read-only profile and class page");
   console.log("PASS "+w+"px "+(empty?"unlinked":"linked")+" geometry "+JSON.stringify(gaps));
   await f.ctx.close();
  }
 }
 console.log("PASS "+checks+" actual built-app profile spacing, navigation, wallet separation and privacy checks");
}finally{await browser.close();await new Promise(r=>server.close(r));}
