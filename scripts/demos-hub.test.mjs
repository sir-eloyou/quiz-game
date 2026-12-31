import {chromium} from "playwright";
import assert from "node:assert/strict";
const base="http://127.0.0.1:3000";
const routes=[
 ["/demo?mode=bingo","Scripture Bingo","bingo"],
 ["/demo/student?mode=bingo","Scripture Bingo","student-play"],
 ["/demo?mode=classic&presentation=quick","Quick Play","presentation"],
 ["/demo?mode=classic&presentation=show","Game Show","presentation"],
 ["/demo?mode=classic&presentation=learn","Learning Mode","presentation"],
 ["/demo?mode=classic","Classic","room"],
 ["/demo?mode=racing","Racing Mode","room"],
 ["/demo?mode=boss","Boss Battle","room"],
 ["/demo?mode=tug","Tug of War","room"],
 ["/demo/local-play","Solo practice","solo"],
 ["/demo?set=learning","Learning games","learningHost"],
 ["/demo/learning-games","Learning games practice","learning"],
 ["/demo/word-search","Word Search","grid"],
 ["/demo/creator","Smart quiz creator","creator"],
 ["/demo/classes","Student cards","roster"],
 ["/demo/analytics","Class analytics","analytics"],
 ["/student?demo=1","Student progress","student"],
];
routes.push(...routes.filter(r=>r[2]==="presentation"||r[2]==="room").map(([path,title])=>[path.replace("/demo?","/demo/student?"),title,"student-play"]));
const retired=["/design-preview","/design-preview?track=quests","/design-preview?track=verse","/design-preview?track=ponder"];
const browser=await chromium.launch({args:["--no-sandbox","--disable-webgl"]});
try{
 for(const width of [390,635,1440]){
  const page=await browser.newPage({viewport:{width,height:width===635?541:900},reducedMotion:"reduce"});page.setDefaultTimeout(15000);
  await page.route("**/*",r=>((r.request().url().startsWith(base)&&["GET","HEAD","OPTIONS"].includes(r.request().method()))||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:"))?r.continue():r.abort());
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const fits=async()=>{await page.evaluate(()=>document.fonts.ready);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"No horizontal overflow at "+width)};
  await page.goto(base);await page.locator(".arena").waitFor();
  assert.equal(await page.locator('main a[href^="/demo"],main a[href^="/design-preview"],main a[href="/student?demo=1"]').count(),0,"All demo links removed from homepage main");
  assert.equal(await page.locator('.arena [aria-label="Hero categories"]').count(),0);
  assert.equal(await page.locator(".arena .hero-voice-icon").count(),0);
  assert.equal(await page.locator(".quest-home-links").getByRole("link",{name:/Explore Heroes/}).getAttribute("href"),"/heroes");
  assert.equal(await page.locator(".quest-home-links").getByRole("link",{name:/My progress/}).getAttribute("href"),"/student");
  assert.equal(await page.locator(".arena").getByRole("link",{name:/Join Game/}).count(),1);
  assert.equal(await page.locator(".arena").getByRole("link",{name:/Create \/ Host/}).count(),1);
  const footer=page.getByRole("navigation",{name:"Explore",exact:true});
  const demos=footer.getByRole("link",{name:"Demos",exact:true});
  assert.equal(await page.locator('a[href="/demos"]').count(),1);
  assert.deepEqual(await footer.locator("a").allTextContents(),["Demos","Join a game","Hero Studio","My progress"]);
  assert.equal(await footer.locator("a span,a svg").count(),0,"No trailing footer arrow icons");
  for(const link of await footer.getByRole("link").all()){
   await link.hover();const style=await link.evaluate(el=>({decoration:getComputedStyle(el).textDecorationLine,background:getComputedStyle(el).backgroundColor}));assert.equal(style.decoration,"none");assert.notEqual(style.background,"rgba(0, 0, 0, 0)");
  }
  await demos.focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");
  assert(await demos.evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle!=="none"&&parseFloat(getComputedStyle(el).outlineWidth)>=2),"Visible keyboard focus");
  await fits();await footer.screenshot({path:"covenant-demo-footer-"+width+".png"});
  await page.locator(".arena").screenshot({path:"covenant-demo-clean-home-"+width+".png"});
  await demos.click();await page.waitForURL(base+"/demos");await page.getByRole("heading",{name:"Demo library",exact:true}).waitFor();
  await fits();assert(await page.getByText("Practice only",{exact:true}).isVisible());
  const list=await page.locator("main a").evaluateAll(links=>links.map(a=>a.getAttribute("href")).filter(h=>h!=="/"));
  assert.deepEqual([...list].sort(),[...routes.map(r=>r[0]),"/demo/student?set=learning","/demo/bingo","/demo/bingo/join"].sort(),"All actual demos exactly once");
  assert.equal(await page.locator('a[href="/demo/bingo"]').count(),1,"Optional shared host remains separate");
  assert.equal(await page.locator('a[href="/demo/student?mode=bingo"]').count(),1,"Local student needs no code");
  assert.equal(await page.locator('main a[href^="/design-preview"]').count(),0);
  assert(!/Scripture study|Verse Mastery|Ponder & Apply|Scripture Quests/i.test(await page.locator("main").innerText()),"Retired study cards are absent");
  await page.locator("main").screenshot({path:"covenant-demo-hub-"+width+".png"});
  for(const retiredPath of retired){await page.goto(base+retiredPath);await page.waitForURL(base+"/demos");await page.getByRole("heading",{name:"Demo library",exact:true}).waitFor();await fits()}
  // Exercise every actual link at mobile and desktop. The mid-width is a
  // layout/interaction check matching the annotated viewport.
  if(width!==635)for(const [path,title,type] of routes){
   await page.goto(base+"/demos");
   await page.locator("main").locator('a[href="'+path+'"]').click();
   await page.waitForURL(base+path);
   if(type==="learningHost"){
    await page.getByText(/Four learning games with simulated students/).waitFor();
    await page.goto(base+"/demos");
    await page.getByRole("link",{name:"Play as Student · Learning games"}).click();
    await page.getByRole("heading",{name:"Play as Student"}).waitFor();
    await page.getByText(/Play Speed Hunt, Mystery Word/).waitFor();
   }else if(type==="presentation"){
    await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
    assert.equal(await page.getByRole("region",{name:"Presentation"}).getByRole("button",{name:new RegExp("^"+title+"\\b")}).getAttribute("aria-pressed"),"true");
    await page.getByText(/^Demo · no grades saved(?: · \d+ teams)?$/).waitFor();
   }else if(type==="bingo"){
    await page.getByRole("button",{name:"Open Player tab"}).waitFor();
   }else if(type==="room"){
    await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
    assert.equal(await page.getByRole("button",{name:title,exact:true}).getAttribute("aria-pressed"),"true");
    await page.getByText(/^Demo · no grades saved(?: · \d+ teams)?$/).waitFor();
   }else if(type==="student-play"){
    await page.getByRole("heading",{name:"Play as Student",exact:true}).waitFor();
    await page.getByText("Student demo · no grades saved",{exact:true}).waitFor();
    await page.getByRole("button",{name:"10 opponents",exact:true}).waitFor();
    await page.getByRole("button",{name:/Start playing/}).waitFor();
   }else if(type==="solo"){
    await page.getByRole("button",{name:"Start Classic",exact:true}).waitFor();
    for(const mode of ["Classic","Racing Mode","Boss Battle","Tug of War"])assert(await page.getByRole("button",{name:new RegExp("^"+mode+"\\b")}).first().isVisible());
   }else if(type==="learning"){
    await page.getByRole("button",{name:/Memory Match/}).waitFor();
   }else if(type==="grid"){
    await page.getByRole("button",{name:"Word Hunt",exact:true}).waitFor();
   }else if(type==="creator"){
    await page.getByRole("heading",{name:"Smart quiz creator",exact:true}).waitFor();
    await page.getByText(/Drafts disappear on refresh/).waitFor();
   }else if(type==="roster"){
    await page.getByText(/Demo · Use fictional names/).waitFor();
   }else if(type==="analytics"){
    await page.getByText("Demo · Fictional classes and scores",{exact:true}).waitFor();
   }else if(type==="student"){
    await page.getByText("Demo · Sample results only",{exact:true}).waitFor();
    await page.getByRole("button",{name:"My Progress",exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:"My Progress",exact:true}).getAttribute("aria-pressed"),"true");
    await page.getByRole("heading",{name:"Quiz history",exact:true}).waitFor();
   }
   console.log("PASS demo direct route",width,path);
  }
  assert.deepEqual(errors,[]);
  await page.close();console.log("PASS clean home, one footer link, no arrows/underline, visible keyboard focus and demos hub at",width);
 }
}finally{await browser.close()}
