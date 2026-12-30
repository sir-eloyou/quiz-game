import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",code="11111111-1111-4111-8111-111111111111";
const original={xp:80,coins:45,unlocked:["dragon"],equipped:"dragon",dailyEarned:4,dailyCap:6,lastAward:null,day:"2026-12-29"};
const quiz={code,title:"Fixture public quiz",access:"public",count:15};
const initial={phase:"finished",players:[{name:"Blue Comet",hero:"dragon",score:4000,ready:true},{name:"Sunny Owl",hero:"fox",score:3500,ready:true}],seat:0,title:quiz.title,mode:"classic",code,round:4,total:5,left:0,submitted:true,publicReward:{status:"earned",xp:20,coins:5}};
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("public-rewards-preview",{recursive:true});const browser=await chromium.launch({headless:true});let checks=0;
const ensure=(x,m)=>{assert.ok(x,m);checks++};
const visible=async loc=>{await loc.first().waitFor({state:"visible",timeout:20000});checks++};
async function finishPodium(page){
 const skip=page.getByRole("button",{name:"Skip reveal",exact:true}).first();
 if(await skip.isVisible()){await skip.click();await skip.waitFor({state:"hidden",timeout:15000});}
 const back=page.getByRole("button",{name:"Return to results",exact:true}).first();
 if(await back.isVisible()){await back.click();await back.waitFor({state:"hidden",timeout:15000});}
 const card=page.getByRole("region",{name:"Public match rewards"});await visible(card);await card.scrollIntoViewIfNeeded();
 ensure(await card.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!hit&&(hit===el||el.contains(hit));}),"reward card visible and not covered by cinematic overlay");
}
async function fixture(width,signed=true,status="earned"){
 const ctx=await browser.newContext({viewport:{width,height:width>900?900:800}});let calls=[],wallet=structuredClone(original);
 await ctx.route("**/*",async r=>{
  let url=r.request().url();
  if(url.startsWith(mock+"/rest/v1/rpc/")){
   const cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
   const api=url.split("/").at(-1),{op,args}=r.request().postDataJSON();calls.push({api,op,args});let data;
   if(api==="quest_public_rewards"){
    if(op==="unlock"&&!wallet.unlocked.includes(args.heroId)){wallet.coins-=30;wallet.unlocked.push(args.heroId);wallet.equipped=args.heroId;}
    if(op==="equip")wallet.equipped=args.heroId;
    data=wallet;
   }else if(api==="quest_access"&&op==="library")data=[quiz];
   else if(api==="quest_student_identity"&&op==="mine")data={classes:[]};
   else if(api==="quest_live_activity")data={items:(args.codes||[]).map(code=>({code,online:0,waiting:0,joinGroup:null,joinMode:null}))};
   else if(api==="quest_match"||api==="quest_group")data={...initial,players:initial.players.map((p,i)=>i===0?{...p,hero:args.hero??wallet.equipped}:p),publicReward:{status:signed?status:"guest",xp:signed&&status==="earned"?20:0,coins:signed&&status==="earned"?5:0}};
   else data={error:"Unmodeled synthetic request"};
   return r.fulfill({status:200,headers:cors,body:JSON.stringify(data)});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return r.continue();return r.abort();
 });
 if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);let page=await ctx.newPage();return {ctx,page,calls};
}
try{
 for(let width of [320,390,768,1024,1366]){
  const f=await fixture(width);const {page,ctx,calls}=f;
  await page.goto(base);await visible(page.getByRole("link",{name:/Public Rewards · 45 coins/}));ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"home public wallet link responsive");if(width===390||width===1366)await page.screenshot({path:"public-rewards-preview/home-"+width+".png",fullPage:true});
  await page.goto(base+"/profile");await visible(page.getByRole("link",{name:/Public Rewards/}));await visible(page.getByText(/80 Public XP · 45 Public Coins/));await page.getByRole("link",{name:/Public Rewards/}).click();
  await visible(page.getByRole("heading",{name:"Public Rewards",exact:true}));await visible(page.getByText("45",{exact:false}));await visible(page.getByText(/at least two qualifying signed-in players/));
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"wallet page overflow");
  ensure(await page.evaluate(()=>Array.from(document.querySelectorAll(".pr-grid>button")).every(tile=>{const a=tile.querySelector("svg")?.getBoundingClientRect(),n=tile.querySelector("strong")?.getBoundingClientRect(),l=tile.querySelector("small")?.getBoundingClientRect(),r=tile.getBoundingClientRect();return a&&n&&l&&a.width>=45&&a.bottom<=n.top+2&&n.bottom<=l.top+2&&l.right<=r.right+1&&l.bottom<=r.bottom+1;})),"public hero art, name and status stack inside cards");
  await page.screenshot({path:"public-rewards-preview/wallet-"+width+".png",fullPage:true});
  let bear=page.locator(".pr-grid button").filter({hasText:/Bear/}).first();await visible(bear);await bear.click();await visible(page.getByRole("region",{name:"Confirm public hero unlock"}));await visible(page.getByText("45 → 15 public coins",{exact:true}));
  ensure(await page.locator('input[name="pin"]').count()===0,"no class PIN");await page.screenshot({path:"public-rewards-preview/confirm-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Confirm public unlock"}).click();await visible(page.getByRole("status").filter({hasText:/Bear unlocked and equipped/}));
  ensure(await bear.innerText().then(x=>x.includes("Equipped")),"owned state");
  ensure(calls.some(x=>x.api==="quest_public_rewards"&&x.op==="unlock"&&x.args.heroId==="bear"),"real public unlock RPC");
  ensure(calls.filter(x=>x.api==="quest_public_rewards"&&x.op==="unlock").every(x=>Object.keys(x.args).join(",")==="heroId"),"no class identifiers, amounts, bearer, PIN");
  await page.screenshot({path:"public-rewards-preview/unlocked-"+width+".png",fullPage:true});
  await page.getByRole("link",{name:/Find a public match/}).click();await visible(page.getByRole("button",{name:/Bear · Change hero/}));await page.getByRole("button",{name:/Bear · Change hero/}).click();await visible(page.getByRole("button",{name:"Character Bear"}));await visible(page.getByRole("button",{name:"Character Dragon"}));ensure(await page.getByRole("button",{name:"Character Owl"}).count()===0,"locked unowned hero absent");
  await page.screenshot({path:"public-rewards-preview/match-picker-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Use Bear"}).click();await page.getByRole("button",{name:/Find group/}).click();await visible(page.getByRole("region",{name:"Public match rewards"}));await visible(page.getByText("+20 Public XP · +5 Public Coins",{exact:true}));
  ensure(calls.some(x=>x.api==="quest_group"&&x.op==="find"&&x.args.hero==="bear"),"equipped account-owned public hero goes to match");
  await finishPodium(page);await page.getByRole("region",{name:"Public match rewards"}).screenshot({path:"public-rewards-preview/earned-card-"+width+".png"});await page.screenshot({path:"public-rewards-preview/earned-"+width+".png",fullPage:true});
  await ctx.close();
 }
 const guest=await fixture(390,false);await guest.page.goto(base+"/match");await visible(guest.page.getByRole("button",{name:/Choose Hero · Random/}));await guest.page.getByRole("button",{name:/Choose Hero · Random/}).click();await visible(guest.page.getByRole("button",{name:"Character Fox"}));ensure(await guest.page.getByRole("button",{name:"Character Dragon"}).count()===0,"guest premium denied picker");await guest.page.getByRole("button",{name:"Random hero",exact:false}).click();await guest.page.getByRole("button",{name:"Find group"}).click();await visible(guest.page.getByText(/Guests earn game points only/));await finishPodium(guest.page);await guest.page.getByRole("region",{name:"Public match rewards"}).screenshot({path:"public-rewards-preview/guest-card-390.png"});await guest.page.screenshot({path:"public-rewards-preview/guest-390.png",fullPage:true});await guest.page.goto(base+"/public-rewards");
 const destination=new URL(guest.page.url());
 ensure(destination.origin===base && destination.pathname==="/login","guest redirected to sign in");
 ensure(destination.searchParams.get("next")==="/public-rewards","return to wallet after sign in");
 await visible(guest.page.getByRole("button",{name:"Sign in",exact:true}));
 await guest.ctx.close();
 const cap=await fixture(390,true,"daily_cap");await cap.page.goto(base+"/match");await visible(cap.page.getByRole("button",{name:"Find group"}));await cap.page.getByRole("button",{name:"Find group"}).click();await visible(cap.page.getByText(/reached today's public reward limit/));await finishPodium(cap.page);await cap.page.getByRole("region",{name:"Public match rewards"}).screenshot({path:"public-rewards-preview/capped-card-390.png"});await cap.page.screenshot({path:"public-rewards-preview/capped-390.png",fullPage:true});await cap.ctx.close();
 console.log("PASS "+checks+" public rewards browser checks: separate signed wallet, responsive UI, hero unlock and owned selection, guest free-only, actual finish outcome, capped/guest explanation and auth gate.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
