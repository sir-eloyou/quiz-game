import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
const first={id:a,className:"Cedar Lake Science · Grade 6",studentName:"Sample Student",verifiedAt:"2026-12-29T09:00:00Z"},second={id:b,className:"Maple History · Grade 6",studentName:"Sample Student",verifiedAt:"2026-12-29T09:00:00Z"};
const card={className:first.className,studentName:first.studentName,xp:325,coins:95,unlocked:["dragon"],look:{characterId:"fox",color:"blue",item:"none"},day:"2026-12-29",daily:{finish:1,correct:5,streak:3},claims:{},gear:{},inventory:[],seasons:[{period:"week",rank:2,me:true,points:900,games:1,size:10}],history:[{title:"Science review · Solar system",date:"2026-12-29T10:00:00Z",subject:"Science",rank:2,score:900,correct:8,total:10,streak:4,fastest:1500,climb:2}]};
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("linked-rewards-preview",{recursive:true});const browser=await chromium.launch({headless:true});let checks=0;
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
    else{if(op==="buy"&&!current.inventory.includes(args.item)){current.coins-=35;current.inventory.push(args.item);current.gear.pet=args.item;}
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
  await visible(page.getByText("Verified class",{exact:false}));await visible(page.getByRole("link",{name:/My Progress/}));await visible(page.getByRole("link",{name:/My Collection/}));await visible(page.getByRole("link",{name:/Hero Shop/}));
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"profile overflow");
  await page.screenshot({path:"linked-rewards-preview/profile-"+width+".png",fullPage:true});
  await page.getByRole("link",{name:/My Progress/}).click();await visible(page.getByRole("heading",{name:first.className}));await visible(page.getByText("Science review · Solar system",{exact:false}));ensure(await page.locator('input[name="pin"]').count()===0,"linked progress no PIN");
  await page.screenshot({path:"linked-rewards-preview/progress-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"My Collection",exact:true}).click();await visible(page.getByRole("heading",{name:"My Collection"}));
  await page.screenshot({path:"linked-rewards-preview/collection-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Hero Shop",exact:true}).click();await visible(page.getByRole("heading",{name:"Hero Shop",exact:true}));
  await page.screenshot({path:"linked-rewards-preview/shop-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:/Buy & equip/}).click();await visible(page.getByText(/coins after purchase/));
  ensure(await page.locator('input[name="pin"]').count()===0,"linked coin confirmation no PIN");await page.screenshot({path:"linked-rewards-preview/confirm-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Confirm purchase",exact:true}).click();await visible(page.getByText("Puff equipped",{exact:true}));
  ensure(calls.some(x=>x.api==="quest_linked_rewards"&&x.op==="buy"&&x.args.item==="puff"),"real linked RPC called");
  ensure(calls.filter(x=>x.api==="quest_linked_rewards").every(x=>!x.args.pin&&!x.args.student&&!x.args.code&&!x.args.token&&!x.args.amount),"no bearer/PIN/price");
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"shop overflow");
  if(width===390||width===1366){f.revoke();await page.getByRole("button",{name:"My Progress",exact:true}).click();await page.evaluate(()=>dispatchEvent(new Event("focus")));await visible(page.getByRole("alert").filter({hasText:"Linked class rewards unavailable"}));await page.screenshot({path:"linked-rewards-preview/revoked-"+width+".png",fullPage:true});}
  await ctx.close();
 }
 const m=await fixture(390,true);await m.page.goto(base+"/profile");await visible(m.page.getByText("2 linked classes",{exact:false}));await m.page.getByRole("link",{name:/Hero Shop/}).click();await visible(m.page.getByRole("heading",{name:/Choose class · Hero Shop/}));await m.page.screenshot({path:"linked-rewards-preview/class-select-390.png",fullPage:true});let chosen=m.page.locator("article").filter({hasText:second.className});await chosen.getByRole("link",{name:"Hero Shop",exact:true}).click();await m.page.waitForURL("**/student?link="+b+"&section=shop");await visible(m.page.getByRole("heading",{name:second.className,exact:true}));await visible(m.page.getByRole("button",{name:"Hero Shop",exact:true}));ensure(m.calls.some(x=>x.api==="quest_linked_rewards"&&x.op==="read"&&x.args.linkId===b),"chosen class only");await m.ctx.close();
 const legacy=await fixture(390,false,false);await legacy.page.goto(base+"/student");await visible(legacy.page.getByLabel("Student PIN"));await legacy.page.getByLabel("Room code").fill("1234567");await legacy.page.getByLabel("Student ID").fill("0011");await legacy.page.getByLabel("Student PIN").fill("123456");await legacy.page.getByRole("button",{name:/Open My Progress/}).click();await visible(legacy.page.getByRole("heading",{name:first.className}));await legacy.page.getByRole("button",{name:"Hero Shop",exact:true}).click();await legacy.page.getByRole("button",{name:/Buy & equip/}).click();await visible(legacy.page.getByLabel("Confirm with student PIN"));await legacy.page.screenshot({path:"linked-rewards-preview/legacy-confirm-390.png",fullPage:true});await legacy.ctx.close();
 console.log("PASS "+checks+" built-app synthetic checks: Profile and class selection, progress/collection/shop, purchase confirmation without PIN, account-only request, revocation clears data, legacy PIN confirmation and five viewport layouts.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
