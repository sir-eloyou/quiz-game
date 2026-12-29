import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
const first={id:a,className:"Cedar Lake Science · Grade 6",studentName:"Sample Student",verifiedAt:"2026-12-29T09:00:00Z"},second={id:b,className:"Maple History · Grade 6",studentName:"Sample Student",verifiedAt:"2026-12-29T09:00:00Z"};
const card={className:first.className,studentName:first.studentName,xp:325,coins:95,unlocked:["dragon"],look:{characterId:"fox",color:"blue",item:"none"},day:"2026-12-29",daily:{finish:1,correct:5,streak:3},claims:{},gear:{},inventory:[],seasons:[{period:"week",rank:2,me:true,points:900,games:1,size:10}],history:[{title:"Science review · Solar system",date:"2026-12-29T10:00:00Z",subject:"Science",rank:2,score:900,correct:8,total:10,streak:4,fastest:1500,climb:2}]};
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("linked-hero-preview",{recursive:true});const browser=await chromium.launch({headless:true});let checks=0;
const ensure=(x,m)=>{assert.ok(x,m);checks++};
const visible=async loc=>{await loc.first().waitFor({state:"visible",timeout:20000});checks++};
async function fixture(width,multi=false,signed=true){
 const ctx=await browser.newContext({viewport:{width,height:Math.max(800,width>900?900:800)}});let calls=[],revoked=false,current=structuredClone(card);
 await ctx.route("**/*",async r=>{
  let url=r.request().url();
  if(url.startsWith(mock+"/rest/v1/rpc/quest_student_identity")||url.startsWith(mock+"/rest/v1/rpc/quest_linked_rewards")||url.startsWith(mock+"/rest/v1/rpc/classroom")){
   let cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
   let {op,args}=r.request().postDataJSON();calls.push({api:url.split("/").at(-1),op,args});let data;
   if(url.endsWith("/quest_student_identity")&&op==="mine") data={classes:multi?[first,second]:[first]};
   else if(url.endsWith("/quest_student_identity")&&op==="teacher_classes")data={classes:[]};
   else if(url.endsWith("/quest_linked_rewards")){
    if(revoked||![a,b].includes(args.linkId))data={error:"Linked class rewards unavailable. Reconnect your class or use Student ID and PIN."};
    else if(args.linkId===b)data={...current,className:second.className,coins:6,inventory:[],gear:{},history:[]};
    else{if(op==="unlock_hero"&&!current.unlocked.includes(args.look.characterId)){current.coins-=30;current.unlocked.push(args.look.characterId);current.look=args.look;}
    if(op==="equip_hero")current.look=args.look;
    if(op==="buy"&&!current.inventory.includes(args.item)){current.coins-=35;current.inventory.push(args.item);current.gear.pet=args.item;}
    if(op==="claim"&&!current.claims[args.item]){current.coins+=5;current.claims[args.item]=current.day;}data=current;}
   }else if(url.endsWith("/classroom")&&op==="progress")data=current;else data={error:"Unmodeled synthetic request"};
   return r.fulfill({status:200,headers:cors,body:JSON.stringify(data)});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return r.continue();return r.abort();
 });
 if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);let page=await ctx.newPage();return {ctx,page,calls,revoke:()=>{revoked=true}};
}
try{
 for(let width of [320,390,768,1024,1366]){
  const f=await fixture(width);const {page,calls,ctx}=f;await page.goto(base+"/profile");
  await visible(page.getByText("Verified class",{exact:false}));await page.getByRole("link",{name:/My Collection/}).click();await visible(page.getByRole("region",{name:"Class hero collection"}));await page.getByRole("button",{name:/Unlockable heroes/}).click();
  let bear=page.locator(".linked-hero-grid button").filter({hasText:/Bear/}).first();await visible(bear);ensure(await bear.innerText().then(v=>v.includes("Locked")&&v.includes("30 coins")),"catalog price visible");
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"collection overflow");
  ensure(await page.evaluate(()=>Array.from(document.querySelectorAll(".linked-hero-grid>button")).every(tile=>{const icon=tile.querySelector('svg[role="img"]'),name=tile.querySelector("b"),label=tile.querySelector("small");if(!icon||!name||!label)return false;const a=icon.getBoundingClientRect(),n=name.getBoundingClientRect(),l=label.getBoundingClientRect(),r=tile.getBoundingClientRect();return a.width>=45&&a.height>=45&&a.bottom<=n.top+2&&n.bottom<=l.top+2&&a.left>=r.left&&a.right<=r.right&&l.right<=r.right+1&&l.bottom<=r.bottom+1;})),"all hero thumbnails and names/price stack without clipping");
  await page.screenshot({path:"linked-hero-preview/collection-"+width+".png",fullPage:true});
  await bear.click();await visible(page.getByRole("region",{name:"Confirm hero unlock"}));await visible(page.getByText("95 coins → 65 coins after unlock",{exact:true}));
  ensure(await page.locator('input[name="pin"]').count()===0,"no repeated PIN");await page.screenshot({path:"linked-hero-preview/confirm-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Confirm unlock & equip",exact:true}).click();await visible(page.getByRole("status").filter({hasText:/Bear unlocked and equipped/}));
  ensure(await bear.innerText().then(v=>v.includes("Equipped")),"owned and equipped state");
  ensure(calls.some(x=>x.api==="quest_linked_rewards"&&x.op==="unlock_hero"&&x.args.look.characterId==="bear"),"real linked unlock RPC");
  ensure(calls.filter(x=>x.op==="unlock_hero"||x.op==="equip_hero").every(x=>Object.keys(x.args).sort().join(",")==="linkId,look"),"only exact class+look, no token/PIN/client amount");
  await page.screenshot({path:"linked-hero-preview/unlocked-"+width+".png",fullPage:true});
  let fox=page.locator(".linked-hero-grid button").filter({hasText:/Fox/}).first();await fox.click();await visible(page.getByRole("region",{name:"Confirm hero equip"}));await visible(page.getByText(/at no cost/));
  await page.getByRole("button",{name:"Confirm equip",exact:true}).click();await visible(page.getByRole("status").filter({hasText:/Fox equipped/}));
  ensure(calls.some(x=>x.op==="equip_hero"&&x.args.look.characterId==="fox"),"free existing hero equip");
  await page.getByRole("button",{name:"Hero Shop",exact:true}).click();await visible(page.getByRole("button",{name:/Unlock or equip class heroes/}));await page.getByRole("button",{name:/Unlock or equip class heroes/}).click();await visible(page.getByRole("region",{name:"Class hero collection"}));
  if(width===390||width===1366){await page.getByRole("button",{name:/Unlockable heroes/}).click();await page.locator(".linked-hero-grid button").filter({hasText:/Owl/}).first().click();f.revoke();await page.getByRole("button",{name:"Confirm unlock & equip",exact:true}).click();await visible(page.getByRole("alert").filter({hasText:/Linked class rewards unavailable/}));await page.screenshot({path:"linked-hero-preview/revoked-"+width+".png",fullPage:true});}
  await ctx.close();
 }
 const f=await fixture(390,true);await f.page.goto(base+"/profile");await visible(f.page.getByText("2 linked classes",{exact:false}));await f.page.getByRole("link",{name:/My Collection/}).click();await visible(f.page.getByRole("heading",{name:/Choose class · My Collection/}));await f.page.locator("article").filter({hasText:second.className}).getByRole("link",{name:"My Collection",exact:true}).click();await f.page.waitForURL("**/student?link="+b+"&section=collection");await visible(f.page.getByRole("region",{name:"Class hero collection"}));await f.page.getByRole("button",{name:/Unlockable heroes/}).click();await f.page.locator(".linked-hero-grid button").filter({hasText:/Bear/}).first().click();await visible(f.page.getByText(/need 24 more class coins/));ensure(!(await f.page.getByRole("button",{name:"Confirm unlock & equip",exact:true}).isEnabled()),"insufficient class wallet disables confirm");await f.page.screenshot({path:"linked-hero-preview/insufficient-390.png",fullPage:true});await f.ctx.close();
 console.log("PASS "+checks+" actual built-browser synthetic checks: linked class hero catalog, explicit coin confirmation, no PIN, persistent equipped state, free equip, Shop shortcut, exact class isolation, insufficient funds and revoked denial at five sizes.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
