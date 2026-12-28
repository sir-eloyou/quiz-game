import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium,webkit} from "playwright";
import fixture,{cookieValue} from "./ui-audit-fixture.mjs";
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000",mock="http://127.0.0.1:54321",out="compact-navbar-audit";
await fs.mkdir(out,{recursive:true});await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const sizes=[[320,568],[360,780],[375,812],[390,844],[420,820],[600,844],[601,844],[844,390],[768,1024],[1024,768],[1366,768]];
const results=[];
function geometry(h){
 const b=x=>{const r=x.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
 const brand=h.querySelector(".quest-brand"),title=brand.querySelector(":scope > span:last-child"),tagline=title.querySelector("small");
 return {viewport:[innerWidth,innerHeight],header:b(h),brand:b(brand),title:b(title),tagline:b(tagline),brandText:brand.textContent,nav:b(h.querySelector("nav")),actions:Array.from(h.querySelectorAll("nav a,nav button")).map(x=>({label:x.innerText,href:x.getAttribute("href"),...b(x)})),documentWidth:document.documentElement.scrollWidth,brandScroll:brand.scrollWidth,brandClient:brand.clientWidth,navScroll:h.querySelector("nav").scrollWidth,navClient:h.querySelector("nav").clientWidth};
}
const noOverlap=(a,b)=>a.right<=b.left+1||a.left>=b.right-1||a.bottom<=b.top+1||a.top>=b.bottom-1;
function validate(g,w,tag){
 assert.ok(g.documentWidth<=w+1,tag+" document overflow "+JSON.stringify(g));
 assert.ok(g.brandScroll<=g.brandClient+1,tag+" brand clipping "+JSON.stringify(g));
 assert.ok(g.navScroll<=g.navClient+1,tag+" nav clipping "+JSON.stringify(g));
 assert.match(g.brandText,/Covenant QuestExplore\. Learn\. Become\./);
 assert.ok(g.brand.left>=0&&g.brand.right<=w+1&&g.brand.height>=44,tag+" brand bounds");
 for(const a of g.actions){assert.ok(a.height>=44&&a.width>=44&&a.left>=0&&a.right<=w+1,tag+" accessible action bounds "+JSON.stringify(a));assert.ok(noOverlap(a,g.brand),tag+" brand/action overlap")};
 for(let i=0;i<g.actions.length;i++)for(let j=i+1;j<g.actions.length;j++)assert.ok(noOverlap(g.actions[i],g.actions[j]),tag+" action overlap");
}
try{
 for(const [engine,impl] of [["chromium",chromium],["webkit",webkit]].filter(([name])=>!process.env.QUIZ_ENGINE||name===process.env.QUIZ_ENGINE)){
  const browser=await impl.launch(engine==="chromium"?{executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl"]}:{});
  for(const [w,h] of sizes){
   const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:"reduce"});
   const external=[];await ctx.route("**/*",r=>{const url=r.request().url();if(url.startsWith(base)||url.startsWith(mock)||/^(data:|blob:)/.test(url))return r.continue();external.push(url);return r.abort()});
   const page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
   const tag=engine+"-"+w+"x"+h;
   await page.goto(base);const header=page.locator("header.quest-header");await header.waitFor();await page.evaluate(()=>document.fonts.ready);
   assert.equal(await header.locator(".quest-brand").count(),1);
   assert.equal(await header.getByRole("link",{name:"Join game",exact:true}).getAttribute("href"),"/join");
   assert.equal(await header.getByRole("link",{name:"Sign in",exact:true}).getAttribute("href"),"/login");
   const after=await header.evaluate(geometry);validate(after,w,tag);
   assert.equal(after.actions.length,3);assert.deepEqual(after.actions.map(x=>x.label),["Join game","Play","Sign in"]);
   if(w<420){
    assert.ok(after.actions.every(x=>x.top>=after.brand.bottom+3),tag+" two rows");
    assert.ok(Math.abs(after.actions[0].width-after.actions[1].width)<=1&&Math.abs(after.actions[0].top-after.actions[1].top)<=1,tag+" equal second row");
    assert.ok(Math.abs((after.tagline.top+after.tagline.bottom)/2-(after.title.top+after.title.bottom)/2)<=2,tag+" title/tagline align");
   }else if(w<=600){
    assert.ok(after.brand.right+3<=after.actions[0].left&&after.actions[0].right+3<=after.actions[1].left,tag+" one row order");
    assert.ok(after.actions.every(x=>Math.abs((x.top+x.bottom)/2-(after.brand.top+after.brand.bottom)/2)<=2),tag+" vertically centered");
   }
   await header.screenshot({path:out+"/"+tag+"-guest-after.png"});await page.screenshot({path:out+"/"+tag+"-guest-page.png"});
   // Remove only the new guest-specific class to render today's production
   // CSS/markup otherwise identically; no screenshot manipulation.
   await header.evaluate(x=>x.classList.remove("quest-header-guest-compact"));
   const before=await header.evaluate(geometry);
   await header.screenshot({path:out+"/"+tag+"-guest-before.png"});
   if(w>=601)assert.deepEqual(after,before,tag+" existing desktop/tablet geometry unchanged");
   if(w>=420&&w<=600)assert.ok(before.header.height-after.header.height>=30,tag+" compact row saves meaningful height");
   await header.evaluate(x=>x.classList.add("quest-header-guest-compact"));
   // Keyboard and real navigation links, without submitting any forms.
   const brand=header.locator(".quest-brand");await brand.focus();await page.keyboard.press("Tab");
   assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute("href")),"/join",tag+" keyboard Join focus");
   await page.keyboard.press("Tab");assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute("href")),"/library");
   await page.keyboard.press("Tab");assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute("href")),"/login",tag+" keyboard Host focus");
   await header.getByRole("link",{name:"Join game",exact:true}).click();await page.waitForURL(base+"/join");assert.equal(new URL(page.url()).pathname,"/join");
   await page.goBack();await header.waitFor();await header.getByRole("link",{name:"Sign in",exact:true}).click();await page.waitForURL(base+"/login");
   await page.getByRole("heading",{name:"Sign in or create an account"}).waitFor();
   // Existing read-only authenticated fixture: current actions, never
   // sign out, create a quiz, send an email or touch real user data.
   await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);await page.goto(base);await header.waitFor();
   assert.equal(await header.locator("nav").getByRole("link",{name:"My Quizzes",exact:true}).getAttribute("href"),"/classroom");
   assert.equal(await header.locator("nav").getByRole("link",{name:"My Classes",exact:true}).getAttribute("href"),"/classroom?tab=classes");
   assert.equal(await header.getByRole("button",{name:"Sign out",exact:true}).count(),1);assert.equal(await header.getByRole("link",{name:"Sign in",exact:true}).count(),0);
   assert.equal(await header.evaluate(x=>x.classList.contains("quest-header-guest-compact")),false);
   const signed=await header.evaluate(geometry);validate(signed,w,tag+" signed");
   assert.equal(signed.actions.length,6);
   await header.screenshot({path:out+"/"+tag+"-teacher.png"});
   assert.equal(errors.length,0,tag+" page errors "+errors.join(" | "));
   results.push({engine,width:w,height:h,before,after,signed,blockedExternal:external});
   console.log("NAVBAR",tag,JSON.stringify({headerBefore:before.header.height,headerAfter:after.header.height,actions:after.actions,teacherActions:signed.actions.length,overflow:false}));
   await ctx.close();
  }
  await browser.close();
 }
 await fs.writeFile(out+"/results.json",JSON.stringify(results,null,2));
}finally{await new Promise(r=>fixture.close(r))}
