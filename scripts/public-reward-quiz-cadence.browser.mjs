import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const codes=["6dea511c-8763-430e-bdce-137997ee49e5","0db09fa3-77d6-4ccf-979e-1e9098b4f398","e052aeab-9ba8-4e57-9b58-37f68ca31a64"];
const quizzes=codes.map((code,i)=>({code,title:["Come, Follow Me 2027 | Jan 11–17 | John 1","Come, Follow Me 2027 | Jan 4–10 | Matthew 2 & Luke 2","Come, Follow Me 2027 | Dec 28–Jan 3 | Matthew 1 & Luke 1"][i],access:"public",count:15}));
const next=new Date(Date.now()+5.5*86400000).toISOString();
const status={ [codes[0]]:{earned:0,remaining:5,nextRewardAt:null,status:"available"},[codes[1]]:{earned:2,remaining:3,nextRewardAt:next,status:"quiz_cooldown"},[codes[2]]:{earned:5,remaining:0,nextRewardAt:null,status:"complete"}};
const wallet={xp:80,coins:45,unlocked:[],equipped:"fox",dailyEarned:0,dailyCap:6,lastAward:null,day:"2026-12-31"};
let checks=0;function check(v,msg){assert.ok(v,msg);checks++;console.log("PASS",msg);}
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("reward-cadence-proof",{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined,args:["--no-sandbox"]});
async function fixture(w,signed=true,fail=false){
 const ctx=await browser.newContext({viewport:{width:w,height:900}});let requests=[];
 await ctx.route("**/*",async r=>{
  const url=r.request().url();
  if(url.startsWith(mock+"/rest/v1/rpc/")){
   const cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
   const api=url.split("/").at(-1),body=r.request().postDataJSON(),{op,args}=body;requests.push({api,body});let data;
   if(api==="quest_public_rewards")data=wallet;
   else if(api==="quest_public_reward_eligibility")data=fail?{error:"Fixture unavailable"}:Object.fromEntries((body.codes||[]).map(code=>[code,status[code]]).filter(([,v])=>v));
   else if(api==="quest_access"&&op==="library")data=quizzes;
   else if(api==="quest_access"&&op==="open")data=quizzes.find(q=>q.code===args.code);
   else if(api==="quest_live_activity")data={items:(args?.codes||[]).map(code=>({code,online:0,waiting:0,joinGroup:null,joinMode:null}))};
   else if(api==="quest_student_identity"&&op==="mine")data={classes:[]};
   else if(api==="quest_match"||api==="quest_group")data={phase:"finished",players:[{name:"Blue Comet",hero:"fox",score:4000,ready:true},{name:"Sunny Owl",hero:"fox",score:3500,ready:true}],seat:0,title:quizzes[2].title,mode:"classic",code:codes[2],round:4,total:5,left:0,submitted:true,publicReward:signed?{status:"edition_cap",xp:0,coins:0,quizRewardsEarned:5,quizRewardsRemaining:0,quizNextRewardAt:null}:{status:"guest",xp:0,coins:0}};
   else data={error:"Unmodeled synthetic request"};
   return r.fulfill({status:200,headers:cors,body:JSON.stringify(data)});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return r.continue();return r.abort();
 });
 if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 return {ctx,page:await ctx.newPage(),requests};
}
try{
 for(const width of [320,390,768,1366]){
  const f=await fixture(width),{page,ctx,requests}=f;
  await page.goto(base);const cards=page.locator(".pq-reward-card");await cards.first().waitFor();
  await page.getByText("0/5 earned",{exact:true}).waitFor();await page.getByText("2/5 earned",{exact:true}).waitFor();await page.getByText("5/5 earned",{exact:true}).waitFor();
  check(await page.getByText(/Next reward in 6 days/).isVisible(),"cooldown exact next date "+width);
  check(await page.getByText(/All 5 rewards earned for this quiz/).isVisible(),"completed state "+width);
  check(await page.getByText("+5 coins · +20 XP",{exact:true}).isVisible(),"available state "+width);
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"home no overflow "+width);
  check(await page.locator(".shelf-actions a:last-child").count()===3,"match remains available for all states "+width);
  check(await page.locator(".shelf-actions a[href^='/study/']").count()===3,"Study Guide retained for all states "+width);
  check(requests.filter(x=>x.api==="quest_public_reward_eligibility").every(x=>Object.keys(x.body).join(",")==="codes"&&x.body.codes.length<=50),"only bounded quiz codes sent "+width);
  if(width===390||width===1366)await page.locator(".public-shelf").screenshot({path:"reward-cadence-proof/home-"+width+".png"});
  await page.goto(base+"/library");await page.getByText("5/5 earned",{exact:true}).waitFor();
  check(await page.locator(".cq-live-card .pq-reward-card").count()===3,"quiz library rewards "+width);
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"library no overflow "+width);
  await page.goto(base+"/library#quiz="+codes[2]);await page.reload();const detail=page.locator(".cq-public-detail");await detail.getByText("5/5 earned",{exact:true}).waitFor();
  check(await detail.getByRole("link",{name:"Study guide",exact:false}).isVisible(),"integrated Study Guide retained on reward detail "+width);
  check(await detail.getByRole("link",{name:"Find match",exact:false}).isVisible(),"integrated Match link retained "+width);
  check(await detail.getByRole("button",{name:"Report quiz",exact:true}).isVisible(),"integrated report entry retained "+width);
  await detail.getByRole("button",{name:"Report quiz",exact:true}).click();const report=page.getByRole("dialog");await report.waitFor();check(!(await report.getByRole("button",{name:"Submit report",exact:true}).isEnabled()),"explanation required on reward detail "+width);await report.getByRole("button",{name:"Cancel",exact:true}).click();
  check(await detail.getByRole("link",{name:"Play solo",exact:false}).count()===0,"no public solo reintroduced "+width);
  if(width===390||width===1366)await detail.screenshot({path:"reward-cadence-proof/integrated-detail-"+width+".png"});
  await page.goto(base+"/match?quiz="+codes[2]);await page.getByText("5/5 earned",{exact:true}).waitFor();
  check(await page.getByRole("button",{name:/Find group/}).isEnabled(),"completed quiz replay still playable "+width);
  if(width===390)await page.locator(".pq-reward-card").screenshot({path:"reward-cadence-proof/match-setup-390.png"});
  await ctx.close();
 }
 const f=await fixture(390);await f.page.goto(base+"/match?quiz="+codes[2]);await f.page.getByRole("button",{name:/Find group/}).click();const result=f.page.getByRole("region",{name:"Public match rewards"});await result.waitFor({timeout:20000});
 check(await result.getByText(/5\/5 rewards earned for this quiz/).isVisible(),"actual match finish lifetime cap message");
 check(!(await result.innerText()).includes("+20 Public XP"),"no earned XP banner on replay");await f.ctx.close();
 const guest=await fixture(390,false);await guest.page.goto(base);await guest.page.getByText("Sign in to see your personal reward eligibility.").first().waitFor();
 check(await guest.page.locator(".pq-reward-card.guest").count()===3,"guest sign-in instead of fake progress");
 check(guest.requests.every(x=>x.api!=="quest_public_reward_eligibility"),"guest does not call eligibility RPC");await guest.ctx.close();
 const error=await fixture(390,true,true);await error.page.goto(base);await error.page.getByText("Reward eligibility unavailable",{exact:true}).first().waitFor();
 check(await error.page.locator(".shelf-actions a:last-child").count()===3,"unavailable rewards do not disable play");
 check(await error.page.locator(".pq-steps").count()===0,"unavailable no fake progress");await error.ctx.close();
 console.log("PASS",checks,"browser checks");
}finally{await browser.close();await new Promise(r=>server.close(r));}
