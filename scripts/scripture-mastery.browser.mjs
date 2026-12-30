import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue,ownerId} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const rare="mastery-esther-courage",epic="mastery-moses-covenant",legend="mastery-paul-witness";
const quiz={code:"6dea511c-8763-430e-bdce-137997ee49e5",title:"Come, Follow Me 2027 | Jan 11–17 | John 1",count:15,access:"public"};
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("mastery-preview",{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});let checks=0;
const check=(v,msg)=>{assert.ok(v,msg);checks++;console.log("PASS",msg)};
async function fixture(w,signed=true){
 const ctx=await browser.newContext({viewport:{width:w,height:930}});
 let state={coins:18,variants:[{sku:rare,cost:10,threshold:80,target:2,mastered:2,owned:false},{sku:epic,cost:20,threshold:85,target:3,mastered:2,owned:false},{sku:legend,cost:30,threshold:90,target:5,mastered:1,owned:false}],mainHero:null};
 let requests=[],matchRequests=[],models=[];
 ctx.on("request",r=>{if(r.url().includes("/characters/mastery-")&&r.url().includes(".glb"))models.push(r.url());});
 await ctx.route("**/*",async r=>{
  let url=r.request().url();
  if(url.startsWith(mock+"/rest/v1/rpc/")){
   const cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
   const api=url.split("/").at(-1),payload=r.request().postDataJSON(),{op,args}=payload;requests.push({api,op,args});let data;
   if(api==="quest_scripture_mastery"){
    if(op==="unlock"){let v=state.variants.find(x=>x.sku===args.sku);assert.ok(args.expectedAccount===ownerId);if(!v.owned){state.coins-=v.cost;v.owned=true;}}
    data=state;
   }else if(api==="quest_hero_collection_manage")data={account:ownerId,items:[],classes:[],default:{hero:"fox",gear:{}}};
   else if(api==="quest_hero_play"){
    if(op==="set_main"){assert.equal(args.context,"public");assert.equal(args.expectedAccount,ownerId);state.mainHero=args.hero;}
    data={eligible:["fox","ot-esther","ot-moses","nt-paul",...state.variants.filter(x=>x.owned).map(x=>x.sku)],mainHero:state.mainHero||"fox",selected:state.mainHero||"fox",mainEligible:true};
   }else if(api==="quest_public_reward_eligibility")data={ [quiz.code]:{earned:0,remaining:5,nextRewardAt:null,status:"available"}};
   else if(api==="quest_public_rewards")data={xp:0,coins:state.coins,unlocked:[],equipped:"fox",dailyEarned:0,dailyCap:6,lastAward:null,day:"2026-12-31"};
   else if(api==="quest_access"&&op==="library")data=[quiz];
   else if(api==="quest_access"&&op==="open"&&args.code===quiz.code)data=quiz;
   else if(api==="quest_group_watch"||api==="quest_watch")data={title:quiz.title,mode:"classic",phase:"open",round:2,total:15,left:19000,players:[{name:"Blue Comet",hero:rare,score:850,ready:true},{name:"Sunny Owl",hero:"fox",score:650,ready:true}]};
   else if(api==="quest_match"||api==="quest_group"){matchRequests.push(args);data={phase:"waiting",players:[{name:"Blue Comet",hero:args.hero??state.mainHero??"fox",score:0,ready:false}],seat:0,title:quiz.title,mode:"classic",code:quiz.code,round:0,total:15,left:60};}
   else data={error:"Unmodeled synthetic request"};
   return r.fulfill({status:200,headers:cors,body:JSON.stringify(data)});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return r.continue();return r.abort();
 });
 if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 return {ctx,page:await ctx.newPage(),requests,matchRequests,state,models};
}
try{
 for(const width of [320,390,768,1366]){
  const f=await fixture(width),{page,ctx,requests,state}=f;
  await page.goto(base+"/profile/collection?tab=mastery");
  const panel=page.getByRole("region",{name:"Scripture Hero Achievements"});await panel.waitFor();
  await panel.getByRole("heading",{name:"Esther · Courage Edition"}).waitFor();
  check(await panel.getByText("Original scripture heroes stay free").isVisible(),"original free note "+width);
  check(await page.getByRole("tab",{name:"Scripture Mastery"}).getAttribute("aria-selected")==="true","mastery deep link selects exact tab "+width);
  check(await panel.getByRole("button",{name:"Unlock for 10 coins"}).isEnabled(),"rare eligible "+width);
  check(await panel.getByText("Earn 2 more coins + master 1 more quiz").isVisible(),"epic both unmet requirements "+width);
  check(await panel.getByText("Earn 12 more coins + master 4 more quizzes").isVisible(),"legendary both requirements "+width);
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"panel responsive "+width);
  if(width===390||width===1366)await panel.screenshot({path:"mastery-preview/vault-"+width+".png"});
  if(width===1366){
   await page.evaluate(()=>localStorage.setItem("cq-data-saver-v1","off"));await page.reload();await panel.getByRole("heading",{name:"Esther · Courage Edition"}).waitFor();
   const rareCard=panel.locator(".sm-card.rare");await rareCard.getByRole("button",{name:"Preview 3D"}).click();await rareCard.locator('[data-renderer="3d"]').waitFor({timeout:30000});
   check(f.models.some(u=>u.includes(rare+".glb")),"actual premium GLB fetched and 3D renderer ready");
   await rareCard.screenshot({path:"mastery-preview/rare-3d.png"});await rareCard.getByRole("button",{name:"Hide 3D"}).click();
  }
  await panel.getByRole("button",{name:"Unlock for 10 coins"}).click();check(await panel.getByText("18 → 8 Public Coins.",{exact:false}).isVisible(),"explicit price review "+width);
  check(requests.every(x=>x.api!=="quest_scripture_mastery"||x.op!=="unlock"),"no purchase before confirm "+width);
  await panel.getByRole("button",{name:"Cancel",exact:true}).click();check(state.coins===18,"cancel no spend "+width);
  await panel.getByRole("button",{name:"Unlock for 10 coins"}).click();await panel.getByRole("button",{name:"Confirm · 10 coins"}).click();
  await panel.getByText(/Courage Edition unlocked/).waitFor();
  check(state.coins===8&&state.variants[0].owned,"exact synthetic purchase "+width);
  await panel.getByRole("button",{name:"Set Public Main Hero",exact:true}).click();await panel.getByText("Public Main Hero saved.",{exact:false}).waitFor();
  check(state.mainHero===rare,"explicit public-only main "+width);
  check(requests.filter(x=>x.api==="quest_scripture_mastery"&&x.op==="unlock").every(x=>Object.keys(x.args).sort().join(",")==="expectedAccount,sku"),"no price/score/client identity override "+width);
  if(width===390||width===1366){
   await page.goto(base+"/public-rewards");
   await page.getByRole("link",{name:"Scripture Hero Achievements",exact:false}).waitFor();
   check(await page.getByRole("link",{name:"Scripture Hero Achievements",exact:false}).getAttribute("href")==="/profile/collection?tab=mastery","public wallet links to mastery tab "+width);
   await page.goto(base+"/library#quiz="+quiz.code);await page.reload();
   const detail=page.locator(".cq-public-detail");await detail.getByText("0/5 earned",{exact:true}).waitFor();
   check(await detail.getByRole("link",{name:"Study guide",exact:false}).isVisible(),"mastery-owned account retains Study Guide + reward eligibility "+width);
   await detail.getByRole("button",{name:"Report quiz",exact:true}).click();
   const report=page.getByRole("dialog");await report.waitFor();check(!(await report.getByRole("button",{name:"Submit report",exact:true}).isEnabled()),"required report explanation retained "+width);
   await report.getByRole("button",{name:"Cancel",exact:true}).click();
   await detail.getByRole("link",{name:"Find match",exact:false}).click();
  }else await page.goto(base+"/match?quiz="+quiz.code);
  await page.getByText("Esther · Courage Edition",{exact:false}).first().waitFor();
  check(await page.locator(".pq-reward-card").getByText("0/5 earned",{exact:true}).isVisible(),"reward cadence visible with owned premium main "+width);
  check(await page.locator(".match-public-wallet-row").isVisible(),"compact public wallet remains visible "+width);
  check(await page.getByRole("button",{name:/Find group/}).isEnabled(),"owned public variant selectable in Match "+width);
  if(width===390){
   await page.locator(".match-current-choice").getByRole("button",{name:/Esther.*Change hero/}).click();
   const picker=page.locator(".match-gallery");
   check(await picker.getByRole("button",{name:"Character Esther · Courage Edition",exact:true}).isVisible(),"owned premium in actual category gallery");
   check(await picker.getByRole("button",{name:"Character Esther",exact:true}).isVisible(),"original free Esther still present");
   check(await picker.getByRole("button",{name:"Character Moses · Covenant Edition",exact:true}).count()===0,"locked premium absent from public gallery");
   check(await picker.getByRole("button",{name:"Set Public Main Hero",exact:true}).count()===0,"current premium main has no redundant save action");
   await picker.getByRole("button",{name:"Use Esther · Courage Edition for this match",exact:true}).click();
  }
  await page.getByRole("button",{name:/Find group/}).click();await page.waitForTimeout(800);
  check(f.matchRequests.some(a=>a.hero===rare),"actual public match request uses owned variant "+width);
  await page.locator('.match-board svg[aria-label="Esther · Courage Edition"]').first().waitFor();
  check(await page.locator('.match-board svg[aria-label="Esther · Courage Edition"]').count()>=1,"player lobby standings renders actual premium identity "+width);
  if(width===1366){
   await page.addInitScript(()=>localStorage.setItem("cq-data-saver-v1","on"));
   await page.goto(base+"/watch#group:33333333-3333-4333-8333-333333333333");await page.reload();
   const tv=page.locator(".tv-leaderboard");await tv.locator('[aria-label="Esther · Courage Edition"]').first().waitFor();
   check(await tv.locator('[aria-label="Esther · Courage Edition"]').count()>=1,"TV spectator standings retains premium identity without WebGL");
   await tv.screenshot({path:"mastery-preview/premium-tv-1366.png"});
  }
  await ctx.close();
 }
 const guest=await fixture(390,false);await guest.page.goto(base+"/profile/collection?tab=mastery");check(new URL(guest.page.url()).pathname==="/login"&&new URL(guest.page.url()).searchParams.get("next")==="/profile/collection?tab=mastery","unsigned mastery view gated with deep-link return");await guest.ctx.close();
 console.log("PASS",checks,"Scripture Mastery browser checks");
}finally{await browser.close();await new Promise(r=>server.close(r));}
