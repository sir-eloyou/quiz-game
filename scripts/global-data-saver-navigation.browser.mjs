import assert from "node:assert/strict";
import http from "node:http";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",out="../global-data-saver-proof";
const roles={regular:"11111111-1111-4111-8111-111111111111",teacher:"22222222-2222-4222-8222-222222222222",master:"33333333-3333-4333-8333-333333333333",reviewer:"44444444-4444-4444-8444-444444444444"};
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url"),date="2026-12-30T00:00:00Z";
const user=role=>({id:roles[role],email:role+"@example.invalid",aud:"authenticated",role:"authenticated",email_confirmed_at:date,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]});
const cookie=role=>"base64-"+b64({access_token:b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:roles[role],exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})+".synthetic-test-only",refresh_token:"synthetic",token_type:"bearer",expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,user:user(role)});
const writes=[];
const guideId="0db09fa3-77d6-4ccf-979e-1e9098b4f398",guideTitle="Come, Follow Me 2027 | Jan 4–10 | Matthew 2 & Luke 2",otherId="99999999-9999-4999-8999-999999999999";
const server=http.createServer(async(req,res)=>{
 const path=new URL(req.url,mock).pathname;res.setHeader("Access-Control-Allow-Origin",base);res.setHeader("Access-Control-Allow-Headers","*");res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");res.setHeader("Content-Type","application/json");if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
 let sub;try{sub=JSON.parse(Buffer.from(String(req.headers.authorization||"").split(".")[1],"base64url")).sub}catch{}
 const role=Object.keys(roles).find(r=>roles[r]===sub);let result=[];
 if(path==="/auth/v1/user"){if(!role){res.writeHead(401);return res.end(JSON.stringify({message:"No synthetic account"}))}result=user(role)}
 else if(path.includes("/rest/v1/rpc/")){let raw="";for await(const chunk of req)raw+=chunk;const data=raw?JSON.parse(raw):{},name=path.split("/").at(-1);
  if(name==="quest_moderation_role")result=role==="master"||role==="reviewer"?role:null;
  else if(name==="quest_hero_journey"){assert.ok(role);result={account:roles[role],default:{hero:"ot-deborah",gear:{pet:"peace-dove"}},classes:[],public:{xp:0,coins:0,rewardedMatches:0},journey:{xp:0,level:1,nextXp:200,recentClassCompleted:0,recentClassGraded:0,recentClassCorrect:0,verifiedQuests:0,achievements:[]}}}
  else if(name==="quest_access"&&data.op==="library")result=[];
  else if(name==="quest_access"&&data.op==="open")result={code:data.args.code,title:data.args.code===guideId?guideTitle:"Synthetic public quiz without guide",access:"public",count:15,questions:[],guests:true};
  else if(name==="quest_access"&&data.op==="report"){assert.ok(role);writes.push([name,data.op,data.args.code]);result=true;}
  else if(name==="quest_live_activity")result={items:[]};
  else if(name==="quest_public_rewards"&&data.op==="read")result={xp:0,coins:0,unlocked:[],equipped:"fox"};
  else if(name==="quest_hero_play"&&data.op==="read")result={eligible:["fox","ot-deborah"],mainHero:"ot-deborah",selected:"ot-deborah",mainEligible:true};
  else if(data.op&&!["read","mine","teacher_classes","library","status"].includes(data.op))writes.push([name,data.op]);
 }
 res.end(JSON.stringify(result));
});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER||"/tmp/chromium",args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const ok=v=>{assert.ok(v);checks++};
async function init(width,role,enabled=false,colorScheme="dark"){
 const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce",colorScheme});
 await ctx.addInitScript(on=>{if(localStorage.getItem("cq-data-saver-v1")===null)localStorage.setItem("cq-data-saver-v1",on?"on":"off")},enabled);
 if(role)await ctx.addCookies([{name:"sb-127-auth-token",value:cookie(role),url:base}]);
 await ctx.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith(mock)||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
 return [ctx,await ctx.newPage()];
}
async function nav(p,w,keyboard=false){
 const n=p.getByRole("navigation",{name:"Main navigation"}),trigger=p.getByRole("button",{name:/navigation menu/});
 if(w<=1100){await trigger.waitFor();if(!(await n.isVisible())){if(keyboard){await trigger.focus();await trigger.press("ArrowDown");}else await trigger.click()}await n.waitFor();eq(await trigger.getAttribute("aria-expanded"),"true")}
 else{await n.waitFor();eq(await trigger.isVisible(),false)}
 eq(await n.locator(".data-saver-toggle").count(),1);
 const btn=n.locator(".data-saver-toggle"),rect=await btn.boundingBox();ok(rect&&rect.width>=44&&rect.height>=44);
 return [n,btn,trigger];
}
async function joinFit(p,w){
 let n=p.getByRole("navigation",{name:"Join options"});await n.waitFor();const game=n.getByRole("link",{name:"Game code",exact:true}),invite=n.getByRole("link",{name:"Class invite",exact:true});
 eq(await game.getAttribute("aria-current"),"page");eq(await invite.getAttribute("aria-current"),null);
 const bounds=await n.evaluate(el=>({width:el.clientWidth,gap:parseFloat(getComputedStyle(el).gap),pad:parseFloat(getComputedStyle(el).paddingLeft),children:[...el.children].map(child=>({w:child.getBoundingClientRect().width,h:child.getBoundingClientRect().height}))}));
 eq(bounds.children.length,2);ok(Math.abs(bounds.children[0].w-bounds.children[1].w)<1.5);ok(bounds.children.every(x=>x.w>=44&&x.h>=44));ok(Math.abs(bounds.children[0].w+bounds.children[1].w+bounds.gap+bounds.pad*2-bounds.width)<=3);
 ok(await p.getByPlaceholder("K7F3QX").isVisible());if([390,1366].includes(w))await p.screenshot({path:out+"/join-game-"+w+".png"});
 await invite.focus();await invite.press("Enter");await p.waitForURL("**/join?type=class");eq(await invite.getAttribute("aria-current"),"page");eq(await game.getAttribute("aria-current"),null);ok(await p.getByLabel("Class invite",{exact:true}).isVisible());if([390,1366].includes(w))await p.screenshot({path:out+"/join-invite-"+w+".png"});
 await game.focus();await game.press("Enter");await p.waitForURL("**/join");eq(await game.getAttribute("aria-current"),"page");
 await p.goto(base+"/join?type=quiz");await p.getByRole("heading",{name:"Open a saved quiz"}).waitFor();ok(await p.getByLabel("Existing quiz link or code",{exact:true}).isVisible());eq(await n.locator("[aria-current=page]").count(),0);await p.goto(base+"/join");
}
async function toggle(btn,enabled){eq(await btn.getAttribute("aria-pressed"),String(!enabled));await btn.press("Space");await btn.getByText("Data Saver "+(enabled?"on":"off"),{exact:true}).waitFor();eq(await btn.getAttribute("aria-pressed"),String(enabled))}
try{
 if(process.env.CAPTURE_BASELINE==="1"){
  for(const w of [390,1366]){
   const [bc,bp]=await init(w,"regular",true);await bp.goto(base+"/profile");await bp.locator(".hv-stage").waitFor({timeout:60000});await nav(bp,w);await bp.screenshot({path:out+"/before-menu-"+w+".png"});await bp.goto(base+"/library#quiz="+guideId);await bp.getByRole("heading",{name:guideTitle}).waitFor({timeout:60000});await bp.screenshot({path:out+"/before-public-detail-"+w+".png"});await bc.close();
  }
  console.log("PASS captured actual pre-refinement menu and public details"); 
 }else{
 const scenarios=process.env.QUICK_DATA_SAVER==="1"?[[390,null],[1366,"master"]]:[[320,null],[390,null],[768,"regular"],[1024,"teacher"],[1100,"master"],[1101,"master"],[1366,"master"],[1366,"reviewer"]];
 for(const [w,role] of scenarios){
  const [ctx,p]=await init(w,role);await p.goto(base+"/library",{waitUntil:"domcontentloaded"});
  let [n,btn,trigger]=await nav(p,w,true);eq(await n.getByRole("link",{name:"Admin",exact:true}).count(),role==="master"?1:0);eq(await n.getByRole("link",{name:"Review",exact:true}).count(),role==="reviewer"?1:0);
  if(role){ok(await n.getByRole("link",{name:"My Classroom",exact:true}).isVisible());ok(await n.getByRole("link",{name:"My Classes",exact:true}).isVisible());ok(await n.getByRole("link",{name:"Profile",exact:true}).isVisible())}else ok(await n.getByRole("link",{name:"Sign in",exact:true}).isVisible());
  eq(await n.locator("[aria-current=page]").count(),1);eq(await n.locator("[aria-current=page]").getAttribute("href"),"/library");eq(await n.locator(".quest-primary").count(),0);
  eq(await p.locator(".quest-library .data-saver-toggle").count(),0);await toggle(btn,true);eq(await p.evaluate(()=>localStorage.getItem("cq-data-saver-v1")),"on");
  eq(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  if([390,768,1366].includes(w)){const screenshot={path:out+"/nav-"+(role||"guest")+"-"+w+".png"};if(w<=1100)await p.screenshot(screenshot);else await p.locator("header.cq-responsive-header").screenshot(screenshot)}
  if(w<=1100){await p.keyboard.press("Escape");eq(await trigger.getAttribute("aria-expanded"),"false");ok(await trigger.evaluate(el=>el===document.activeElement));[n,btn]=await nav(p,w)}
  await n.getByRole("link",{name:"Join game",exact:true}).click();await p.waitForURL("**/join");[n,btn]=await nav(p,w);eq(await n.locator("[aria-current=page]").count(),1);eq(await n.locator("[aria-current=page]").getAttribute("href"),"/join");eq(await btn.getAttribute("aria-pressed"),"true");await toggle(btn,false);
  await p.reload();[n,btn]=await nav(p,w);eq(await btn.getAttribute("aria-pressed"),"false");eq(await p.evaluate(()=>localStorage.getItem("cq-data-saver-v1")),"off");
  if(w<=1100)await p.keyboard.press("Escape");await joinFit(p,w);
  if(w===390&&!role){await ctx.addCookies([{name:"sb-127-auth-token",value:cookie("regular"),url:base}]);await p.reload();[n,btn]=await nav(p,w);eq(await btn.getAttribute("aria-pressed"),"false");ok(await n.getByRole("link",{name:"Profile",exact:true}).isVisible())}
  await ctx.close();console.log("PASS main navigation shared Data Saver",w,role||"guest");
 }
 const [ctx,p]=await init(1366,"regular",true);await p.goto(base+"/profile");
 const stage=p.locator(".hv-stage"),renderer=stage.locator('[data-renderer="illustration"]');await renderer.waitFor({timeout:90000});eq(await stage.locator("canvas").count(),0);eq(await p.locator(".hv-mainhero .hv-gear").count(),0);ok(await p.getByRole("link",{name:/Open Hero Vault/}).isVisible());eq(await stage.locator("[data-reward=peace-dove]").count(),1);await p.screenshot({path:out+"/profile-no-slots-desktop.png"});
 let [n,btn]=await nav(p,1366);await toggle(btn,false);await stage.locator('[data-renderer="3d"]').waitFor({timeout:90000});eq(await stage.locator("canvas").count(),1);await toggle(btn,true);await renderer.waitFor({timeout:90000});eq(await stage.locator("canvas").count(),0);
 await p.setViewportSize({width:390,height:900});await renderer.waitFor({timeout:90000});eq(await p.locator(".hv-mainhero .hv-gear").count(),0);eq(await stage.locator("[data-reward=peace-dove]").count(),1);await p.screenshot({path:out+"/profile-no-slots-phone.png"});await p.setViewportSize({width:1366,height:900});await p.goto(base+"/match");[n,btn]=await nav(p,1366);const game=p.getByRole("group",{name:"Player game controls"}).getByRole("button",{name:"Data Saver on",exact:true});await game.waitFor();await game.press("Space");eq(await btn.getAttribute("aria-pressed"),"false");await toggle(btn,true);eq(await game.getAttribute("aria-pressed"),"true");await ctx.close();
 eq(writes,[]);console.log("PASS "+checks+" role, mobile/desktop navigation, active-route styling, persistence, shared live toggle, genuine 3D/fallback checks; no data writes");
 for(const [w,scheme,role] of [[320,"dark",null],[390,"light",null],[768,"dark","teacher"],[1366,"light","master"]]){
  const [dc,dp]=await init(w,role,true,scheme);await dp.goto(base+"/library#quiz="+guideId);
  const section=dp.locator(".cq-public-detail");await section.getByRole("heading",{name:guideTitle}).waitFor({timeout:60000});const primary=section.getByRole("link",{name:"Find match",exact:true}),secondary=section.getByRole("link",{name:"Study guide",exact:true}),back=section.getByRole("link",{name:"Back to library",exact:false});
  eq(await primary.getAttribute("href"),"/match?quiz="+guideId);eq(await secondary.getAttribute("href"),"/study/"+guideId);eq(await back.getAttribute("href"),"/library");eq(await section.getByRole("button",{name:/Start practice|Play solo|Copy quiz code/}).count(),0);eq(await section.getByRole("link",{name:/Play solo|Start practice|Copy quiz code/}).count(),0);
  const report=section.getByRole("button",{name:"Report quiz",exact:true});
  if(!role){await report.click();const dialog=dp.getByRole("dialog",{name:"Report a concern"});await dialog.waitFor();ok((await dialog.getByRole("link",{name:"Sign in to report"}).getAttribute("href")).startsWith("/login?next="));await dialog.getByRole("button",{name:"Cancel"}).click();}
  for(const el of [primary,secondary,back,report]){const r=await el.boundingBox();ok(r&&r.width>=44&&r.height>=44)}
  eq(await dp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await primary.focus();eq(await primary.evaluate(el=>el===document.activeElement),true);await dp.keyboard.press("Tab");eq(await secondary.evaluate(el=>el===document.activeElement),true);
  await dp.screenshot({path:out+"/public-detail-"+w+"-"+scheme+".png"});
  if(role==="teacher"){await report.click();await dp.getByRole("dialog",{name:"Report a concern"}).getByRole("button",{name:"Cancel"}).click()}
  await dp.goto(base+"/library#quiz="+otherId);await dp.reload();await section.getByRole("heading",{name:"Synthetic public quiz without guide"}).waitFor({timeout:60000});eq(await section.getByRole("link",{name:"Study guide"}).count(),0);eq(await section.getByRole("link",{name:"Find match",exact:true}).getAttribute("href"),"/match?quiz="+otherId);
  await dc.close();console.log("PASS public detail action cluster",w,scheme,role||"guest");
 }
 eq(writes,[["quest_access","report",guideId]]);console.log("PASS "+checks+" combined actual browser checks; only synthetic report exercised, no production data writes");
 }
}finally{await browser.close();server.close()}
