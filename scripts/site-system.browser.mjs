// Read-only synthetic route and responsive checks for the site-wide design.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import fixture,{cookieValue,quizId,gameId} from "./ui-audit-fixture.mjs";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const port=Number(process.env.PORT||3000), base="http://127.0.0.1:"+port, mock="http://127.0.0.1:54321";
process.env.CREATOR_PORT=String(port);
const publicRoutes=[
 ["/","Choose a game"],["/join","Join a game"],["/login","Welcome back"],
 ["/library",null],["/heroes","Heroes"],["/demos",null],["/demo",null],
 ["/match?mode=tug",null],["/watch",null],["/student",null],["/student?demo=1",null],
];
const signedRoutes=[
 ["/classroom","My classroom"],["/classroom?create=1",null],["/quizzes","My quizzes"],
 ["/quizzes/new",null],["/quizzes/"+quizId,null],["/quizzes/"+quizId+"/host","Host setup"],
 ["/games/"+gameId,null],["/my-classes",null],["/profile","My profile"],["/profile/collection",null],
];
const evidence=process.env.CQ_EVIDENCE_DIR;
if(evidence)await fs.mkdir(evidence,{recursive:true});
await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const findings=[];
try{
 for(const width of [320,768,1440]){
  for(const signed of [false,true]){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
   let submittedNickname=null;
   await ctx.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin===mock&&u.pathname.endsWith("/quest_group")){
     const h={"access-control-allow-origin":base,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"*","content-type":"application/json"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:h,body:""});
     submittedNickname=route.request().postDataJSON()?.args?.nickname;
     return route.fulfill({status:400,headers:h,body:JSON.stringify({message:"Synthetic test stop"})});
    }
    if(u.origin===mock&&u.pathname.endsWith("/quest_access")){
     const h={"access-control-allow-origin":base,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"*","content-type":"application/json"};
     return route.fulfill({status:route.request().method()==="OPTIONS"?204:200,headers:h,body:route.request().method()==="OPTIONS"?"":JSON.stringify([{code:quizId,title:"Synthetic long public quiz title for layout checking",count:15,access:"public"}])});
    }
    if(u.origin===mock||u.origin===base||["data:","blob:"].includes(u.protocol))return route.continue();
    return route.abort();
   });
   if(signed)await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
   const page=await ctx.newPage();let errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   for(const [path,heading] of signed?signedRoutes:publicRoutes){
    errors=[];
    try{
     await page.goto(base+path,{waitUntil:"domcontentloaded"});
     if(heading)await page.getByRole("heading",{name:heading,exact:true}).first().waitFor({timeout:12000});
     await page.evaluate(()=>document.fonts.ready);
     if(path==="/match?mode=tug"){
      const controls=page.getByRole("group",{name:"Player game controls"});
      const box=await controls.boundingBox();
      const buttons=await controls.locator("button,a").evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,width:r.width,height:r.height}}));
      assert(box&&buttons.length===3&&buttons.every(b=>b.height>=44),"player controls visible");
      assert(Math.max(...buttons.map(b=>b.width))-Math.min(...buttons.map(b=>b.width))<=2,"equal player controls");
      assert(Math.abs(buttons[2].x+buttons[2].width-(box.x+box.width))<=2,"controls fill available width");
     }
     const m=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,headings:[...document.querySelectorAll("h1,h2")].slice(0,3).map(x=>x.textContent?.trim())}));
     if(m.scroll>width+1)findings.push({width,signed,path,problem:"horizontal overflow",...m});
     if(errors.length)findings.push({width,signed,path,problem:"page errors",errors:[...errors]});
     if(evidence&&[390,1440].includes(width))await page.screenshot({path:evidence+"/"+width+"-"+(signed?"host-":"guest-")+path.split("?")[0].replaceAll("/","_")+".png",fullPage:false});
     if(evidence&&width===320&&["/","/join","/login"].includes(path)&&!signed)await page.screenshot({path:evidence+"/"+width+path.replaceAll("/","_")+".png"});
    }catch(e){findings.push({width,signed,path,problem:e.message.slice(0,280),actual:page.url()});}
   }
   if(!signed){
    await page.goto(base+"/");
    if(width<=1100){
     const menu=page.getByRole("button",{name:"Open navigation menu"});await menu.click();
     assert(await page.getByRole("link",{name:"Join game",exact:true}).first().isVisible());
     await page.keyboard.press("Escape");assert.equal(await menu.getAttribute("aria-expanded"),"false");
    }
    const hub=page.locator("#game-hub");
    await hub.getByRole("button",{name:"Tug of War"}).click();
    assert(await hub.getByRole("heading",{name:"Tug of War",exact:true}).isVisible());
    await hub.getByRole("button",{name:/Find Game/}).click();
    const random=hub.getByRole("button",{name:"Random hero",exact:true});
    await random.waitFor();
    const selected=hub.getByRole("status");
    const beforeRandom=await selected.innerText();
    await random.click();
    assert.notEqual(await selected.innerText(),beforeRandom,"Random hero changes the preview");
    assert.equal(await random.getAttribute("aria-pressed"),"true");
    await hub.getByLabel("Nickname").fill("!");
    await hub.getByRole("button",{name:/Next: Choose a Quiz/}).click();
    await hub.getByRole("alert").waitFor();
    await hub.getByLabel("Nickname").fill("Sunny Fox");
    await hub.getByRole("button",{name:/Next: Choose a Quiz/}).click();
    await page.getByRole("heading",{name:"Choose a Quiz"}).waitFor();
    assert.equal(await page.getByLabel("Nickname").count(),0);
    assert(!page.url().includes("Sunny"));
    assert.notEqual(new URL(page.url()).searchParams.get("hero"),"random");
    await page.getByRole("button",{name:/Find group|Join waiting group/}).waitFor({timeout:20000});
    await page.getByRole("button",{name:/Find group|Join waiting group/}).click();
    await page.waitForTimeout(500);
    assert.equal(submittedNickname,"Sunny Fox");
    await page.getByRole("link",{name:/Back to Choose Hero/}).click();
    await page.getByRole("heading",{name:"Choose your hero"}).waitFor();
    assert.equal(await page.getByLabel("Nickname").inputValue(),"Sunny Fox");
    assert.equal(await page.getByText(/Team Blaze vs Team Tide. Each fully correct answer/).count(),0);
    assert.equal(await page.getByRole("button",{name:/Choose Hero · Random/}).count(),0);
   }
   await ctx.close();
  }
 }
 if(evidence){
  const ctx=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:"reduce",deviceScaleFactor:1});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());return [base,mock].includes(u.origin)||["data:","blob:"].includes(u.protocol)?r.continue():r.abort()});
  const page=await ctx.newPage();
  await page.goto(base+"/");await page.locator("#game-hub").getByRole("button",{name:"Boss Battle"}).click();
  await page.evaluate(()=>document.fonts.ready);
  await page.locator("#game-hub").screenshot({path:evidence+"/game-hub-final.png"});
  await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  await page.goto(base+"/quizzes/"+quizId+"/host?mode=boss");
  await page.getByRole("heading",{name:"Host setup"}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.locator(".unified-host").screenshot({path:evidence+"/host-setup-final.png"});
  await ctx.close();
 }
}finally{await browser.close();await new Promise(r=>fixture.close(r));}
console.log("SITE SYSTEM FINDINGS",JSON.stringify(findings,null,2));
if(findings.length)process.exitCode=1;else console.log("PASS site-system route and interaction checks");
