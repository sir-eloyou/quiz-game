import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue,setPopulated,ownerId} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
const first={id:a,className:"Cedar Lake Science",studentName:"Synthetic private name",verifiedAt:"2026-12-29T09:00:00Z"},second={id:b,className:"Maple History",studentName:"Another private name",verifiedAt:"2026-12-29T09:00:00Z"};
const card={className:first.className,studentName:first.studentName,xp:600,coins:95,unlocked:["dragon"],look:{characterId:"dragon",color:"teal",item:"halo",outfit:"armor",hair:"tails"},day:"2026-12-29",daily:{finish:1,correct:5,streak:3},claims:{},gear:{pet:"puff",gear:"orbit"},inventory:["puff","orbit"],seasons:[],history:[]};
const secondCard={...card,className:second.className,studentName:second.studentName,xp:110,unlocked:[],look:{characterId:"ot-deborah",color:"blue",item:"none"},gear:{pet:"ember",outfit:"mantle"},inventory:["ember","mantle"]};
setPopulated(true);await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("linked-hero-preview",{recursive:true});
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
const hero=p=>p.locator(".class-hero-panel");
async function verifyA(f){
 const p=f.page, h=hero(p);await visible(h.getByText("Dragon",{exact:true}));await visible(h.getByText("Puff",{exact:true}));await visible(h.getByText("Orbit",{exact:true}));
 ensure((await h.locator("[data-equipped-hero]").getAttribute("data-equipped-hero"))==="dragon","actual equipped hero");
 ensure((await h.locator("[data-equipment]").getAttribute("data-equipment")).includes("spark,wings,puff,orbit"),"shared classroom XP and gear rendering");
 ensure(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"responsive page geometry");
 ensure(await h.getByText(/Synthetic private name/).count()===0,"no roster name shown");
 ensure(await p.locator(".class-hero-model .sr-only").evaluate(el=>el.getBoundingClientRect().width<=2),"no visual speech caption");
 ensure(f.calls.filter(x=>x.api==="quest_linked_rewards").every(x=>x.op==="read"&&Object.keys(x.args).length===1&&x.args.linkId===a),"read only same class no bearer or PIN");
}
try{
 for(const w of [320,390,768,1366]){
  const f=await fixture(w);await f.page.goto(base+"/");await verifyA(f);
  await visible(f.page.getByRole("link",{name:/Public Rewards · 35 coins/}));
  ensure(await f.page.getByRole("link",{name:/Public Rewards · 35 coins/}).getAttribute("href")==="/public-rewards","separate public wallet on home");
  ensure(await f.page.getByRole("link",{name:"Find Match",exact:true}).getAttribute("href")==="/match","public match not prefilled with class gear");
  await f.page.locator(".public-shelf").getByRole("heading",{name:"Synthetic public science quiz",exact:true}).waitFor({timeout:20000});
  try{await hero(f.page).locator('[data-renderer="3d"]').waitFor({timeout:8000})}catch{}
  await f.page.locator(".arena").screenshot({path:"linked-hero-preview/home-"+w+".png"});
  await f.page.goto(base+"/profile");await verifyA(f);
  await visible(f.page.getByText("140 Public XP · 35 Public Coins · Separate from class rewards",{exact:true}));
  ensure(await f.page.getByRole("link",{name:/Public Rewards/}).getAttribute("href")==="/public-rewards","Profile public wallet is separate from class reward shortcuts");
  ensure((await f.page.getByRole("link",{name:/Hero Shop/}).getAttribute("href")).includes("link="+a),"class reward shortcuts share own selected link");
  try{await hero(f.page).locator('[data-renderer="3d"]').waitFor({timeout:8000})}catch{}
  await f.page.screenshot({path:"linked-hero-preview/profile-"+w+".png",fullPage:true});await f.ctx.close();
 }
 const added=await fixture(390);await added.page.goto(base+"/");await verifyA(added);added.addClass();await added.page.waitForTimeout(1600);await added.page.evaluate(()=>dispatchEvent(new Event("focus")));await visible(hero(added.page).locator(".class-hero-empty").getByText("Choose your class",{exact:true}));ensure(await hero(added.page).locator("[data-equipped-hero]").count()===0,"new second class needs an explicit choice rather than former sole default");await added.ctx.close();
 const m=await fixture(390,{multi:true});await m.page.goto(base+"/");await visible(hero(m.page).locator(".class-hero-empty").getByText("Choose your class",{exact:true}));
 ensure(m.calls.filter(x=>x.api==="quest_linked_rewards").length===0,"multiple classes not selected by guessing");
 await hero(m.page).getByRole("combobox",{name:"Choose class for displayed hero"}).selectOption(b);
 await visible(hero(m.page).getByText("Deborah",{exact:true}));await visible(hero(m.page).getByText("Ember",{exact:true}));await visible(hero(m.page).getByText("Royal mantle",{exact:true}));
 ensure(await hero(m.page).getByText("Puff",{exact:true}).count()===0,"no cross-class equipment");
 await m.page.locator(".arena").screenshot({path:"linked-hero-preview/home-multiclass-390.png"});
 await m.page.goto(base+"/profile");await visible(hero(m.page).getByText("Ember",{exact:true}));
 ensure((await m.page.getByRole("link",{name:/Hero Shop/}).getAttribute("href")).includes("link="+b),"selection persisted for same account on Profile");
 await hero(m.page).getByRole("combobox",{name:"Choose class for displayed hero"}).selectOption(a);await visible(hero(m.page).getByText("Puff",{exact:true}));
 ensure(await hero(m.page).getByText("Ember",{exact:true}).count()===0,"switch clears prior equipment");
 await m.page.goBack();await visible(hero(m.page).getByText("Puff",{exact:true}));ensure(await hero(m.page).getByText("Ember",{exact:true}).count()===0,"Back restores latest explicit choice, not cached prior class");await m.page.goto(base+"/profile");await visible(hero(m.page).getByText("Puff",{exact:true}));
 m.changePet();await m.page.waitForTimeout(1600);await m.page.evaluate(()=>dispatchEvent(new Event("focus")));await visible(hero(m.page).getByText("Ember",{exact:true}));ensure(await hero(m.page).getByText("Puff",{exact:true}).count()===0,"re-read actual equipped gear on focus");
 m.revoke();await m.page.waitForTimeout(1600);await m.page.evaluate(()=>dispatchEvent(new Event("focus")));await visible(m.page.getByText("Home hero · This device",{exact:true}));ensure(await hero(m.page).count()===0,"revoked links immediately lose class hero");
 ensure(!(await m.page.evaluate(()=>JSON.stringify(sessionStorage))).includes("Puff"),"no reward record in browser selection storage");
 await m.ctx.close();
 for(const [name,options] of [["nohero",{noLook:true}],["unavailable",{broken:true}]]){
  const f=await fixture(390,options);await f.page.goto(base+"/");await visible(hero(f.page).getByText(name==="nohero"?"No hero equipped yet":"Class hero unavailable",{exact:true}));
  ensure(await f.page.locator("[data-home-hero],[data-equipped-hero]").count()===0,"no random hero substituted as owned");
  await f.page.locator(".arena").screenshot({path:"linked-hero-preview/"+name+"-390.png"});await f.ctx.close();
 }
 const guest=await fixture(390,{signed:false});await guest.page.goto(base+"/");await visible(guest.page.getByRole("button",{name:"Next hero"}));let firstHero=await guest.page.locator("[data-home-hero]").getAttribute("data-home-hero");await guest.page.getByRole("button",{name:"Next hero"}).click();ensure(await guest.page.locator("[data-home-hero]").getAttribute("data-home-hero")!==firstHero,"guest carousel unchanged");ensure(guest.calls.length===0,"guest never requests private links or class rewards");await guest.ctx.close();
 console.log("PASS "+checks+" linked hero checks, four responsive built-app sizes, matching equipped gear, class choice, same-account selection, reward refresh, revocation, guest and privacy.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
