import {chromium} from "playwright";
import fs from "node:fs/promises";
import server,{cookieValue,quizId,gameId,setPopulated} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const layouts={phone:[[320,740],[360,800],[390,844],[414,896]],tablet:[[768,1024],[844,390],[1024,768]],wide:[[1366,900],[390,844,true]]};
const cases=layouts[process.argv[2]||"phone"],report=[];
const out="responsive-review";await fs.mkdir(out,{recursive:true});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({args:["--no-sandbox"]});
let page,tag,errors;
const assert=(value,message)=>{if(!value)throw Error(message)};
const record=async name=>{
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);
 const metrics=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,offscreen:[...document.querySelectorAll("body *")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&(r.right>innerWidth+2||r.left< -2)&&!e.closest('[class*="scroll"],.class-sections,.hero-roster')&&getComputedStyle(e).position!=="absolute"}).slice(0,12).map(e=>e.tagName+"."+String(e.className).slice(0,80))}));
 const item={tag,name,url:page.url().replace(base,""),...metrics,errors:[...errors],overflow:metrics.scrollWidth>metrics.width+1};report.push(item);console.log(JSON.stringify(item));
 if(item.overflow||errors.length||["home","host-racing-manual-return","spectator-classic-lobby","spectator-classic-round","nav-menu-open","classroom","classic-preview","classic-footer","practice-open","hero-studio","public-home-empty","public-library-empty","public-home-populated","public-library-populated","local-classic-question","host-classic","profile"].includes(name)&&(/^(320|390|768|1366)/.test(tag))) await page.screenshot({path:out+"/"+tag+"-"+name+".png",fullPage:!["nav-menu-open","practice-open","classic-footer"].includes(name)});
};
const check=async(name,action)=>{errors=[];try{await action();await record(name)}catch(e){console.log("UNVERIFIED",tag,name,e.message);report.push({tag,name,unverified:e.message});await page.screenshot({path:out+"/"+tag+"-"+name+"-error.png"}).catch(()=>{});}};
const goto=async path=>{await page.goto(base+path,{waitUntil:"domcontentloaded"});await page.locator("main").first().waitFor();if(tag.endsWith("-large"))await page.addStyleTag({content:"html{font-size:125%}"});};
const fit=async loc=>{const r=await loc.boundingBox();assert(r&&r.x>=-1&&r.x+r.width<=page.viewportSize().width+1,"Control clipped: "+await loc.innerText());};
const guest=[["home","/"],["join","/join?hero=ot-david"],["library","/library"],["matching","/match"],["heroes","/heroes"],["login","/login"],["student","/student"],["student-demo","/student?demo=1"],["demos","/demos"],["demo-lobby","/demo"],["creator-demo","/demo/creator"],["classes-demo","/demo/classes"],["analytics-demo","/demo/analytics"],["local-mode-selection","/demo/local-play"],["design-preview","/design-preview"],["classic-player-no-seat","/play/000000"],["classroom-player-no-seat","/room/0000000?student=1"],["watch-no-seat","/watch"]];
try{
for(const [width,height,large] of cases){
 tag=width+"x"+height+(large?"-large":"");
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
 await ctx.addInitScript(()=>{window.__reviewAudio=[];const Orig=window.Audio;window.Audio=function(url){const audio=new Orig(url);if(String(url).includes("/audio/voices/"))audio.addEventListener("playing",()=>window.__reviewAudio.push(audio));return audio;};});
 await ctx.route("**/*",r=>/^(data:|blob:)/.test(r.request().url())||r.request().url().startsWith(base)||r.request().url().startsWith(mock)?r.continue():r.abort());
 page=await ctx.newPage();page.setDefaultTimeout(8500);errors=[];page.on("pageerror",e=>errors.push(e.message));
 for(const [name,path] of guest)await check(name,()=>goto(path));
 await check("public-home-empty",async()=>{setPopulated(false);await goto("/");const c=page.locator(".cq-public-empty");await c.getByRole("heading",{name:"Be the first to create a quiz"}).waitFor();assert((await c.getByRole("link",{name:/Create Quiz/}).getAttribute("href")).startsWith("/login?next="),"Guest CTA must lead to sign-in");await c.scrollIntoViewIfNeeded();await fit(c);if([320,390,768,1366].includes(width))await c.screenshot({path:out+"/"+tag+"-public-home-empty-card.png"})});
 await check("public-library-empty",async()=>{await goto("/library");const c=page.locator(".cq-public-empty");await c.waitFor();await fit(c);await fit(c.getByRole("link",{name:/Create Quiz/}));await fit(c.getByRole("link",{name:"Explore Demos"}));if([320,390,768,1366].includes(width))await c.screenshot({path:out+"/"+tag+"-public-library-empty-card.png"})});
 await check("public-home-populated",async()=>{setPopulated(true);await goto("/");await page.locator(".quiz-shelf").getByText("Synthetic public science quiz").waitFor();assert(await page.locator(".cq-public-empty").count()===0,"Nonempty should not show empty state")});
 await check("public-library-populated",async()=>{await goto("/library");await page.getByText("Synthetic public science quiz").waitFor();assert(await page.locator(".cq-public-empty").count()===0,"Nonempty should retain quiz card")});
 setPopulated(false);
 for(const [mode,slug] of [["Classic","classic"],["Racing Mode","racing"],["Boss Battle","boss"],["Tug of War","tug"]]){
  await check("local-"+slug+"-question",async()=>{await goto("/demo/local-play");await page.getByRole("button",{name:new RegExp("^"+mode+"\\b")}).first().click();await page.getByRole("button",{name:"Start "+mode,exact:true}).click();await page.locator(".quest-question .grid > button").first().waitFor()});
  await check("local-"+slug+"-reveal",async()=>{await page.locator(".quest-question .grid > button").first().click();if(mode==="Tug of War"){await page.getByRole("button",{name:"Pass to Tide →"}).click();await page.getByRole("button",{name:"Ready",exact:true}).click();await page.locator(".quest-question .grid > button").first().click()}await page.getByRole("button",{name:"Next question →"}).waitFor()});
 }
 for(const slug of ["classic","racing","boss","tug"]){
   await check("host-"+slug,async()=>{await goto("/demo?mode="+slug+"&presentation=quick");await page.getByRole("button",{name:/Start game/}).waitFor()});
   const host=page;
   let tv;
   await check("spectator-"+slug,async()=>{
     const opened=ctx.waitForEvent("page");await host.getByRole("button",{name:"Open demo TV",exact:true}).click();tv=await opened;await tv.locator(".quest-tv h1").waitFor();
     page=tv;
     assert(await page.locator(".quest-tv header").isVisible(),"TV header missing");
     await record("spectator-"+slug+"-lobby");
     page=host;await host.getByRole("button",{name:/Start game/}).click();
     await host.getByRole("button",{name:/Reveal answers/}).waitFor({timeout:18000});
     page=tv;await tv.getByRole("heading",{name:/Round/}).waitFor({timeout:12000});
     await record("spectator-"+slug+"-round");
     page=host;await host.getByRole("button",{name:/Reveal answers/}).click();if(slug==="racing"){await host.getByRole("button",{name:/Return to results/}).waitFor({timeout:18000});await record("host-racing-manual-return");await host.getByRole("button",{name:/Return to results/}).click();}await host.locator(".round-review").waitFor({timeout:18000});
   });
   page=host;if(tv)await tv.close();
 }
 await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 await check("classroom",async()=>{await goto("/classroom");await page.getByRole("heading",{name:"My classroom",exact:true}).waitFor();const tabs=page.locator(".class-sections");assert(await tabs.getByRole("button").count()===6,"Missing classroom destination");const values=await tabs.getByRole("button").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().y));assert(Math.max(...values)-Math.min(...values)<2,"Tabs wrap");await fit(page.getByRole("button",{name:/Create quiz/}).first())});
 if(width<=960)await check("nav-menu",async()=>{const trigger=page.getByRole("button",{name:"Open navigation menu"});await trigger.click();const nav=page.getByRole("navigation",{name:"Main navigation"});for(const label of ["Join game","Play","My Classroom","Profile"])await fit(nav.getByRole("link",{name:label,exact:true}));await fit(nav.getByRole("button",{name:"Sign out",exact:true}));await record("nav-menu-open");await page.keyboard.press("Escape");assert(await trigger.getAttribute("aria-expanded")==="false","Escape fails");});
 for(const section of ["Classes","Gradebook","Analytics","History","Archive"])await check("classroom-"+section.toLowerCase(),async()=>{await page.locator(".class-sections").getByRole("button",{name:section,exact:true}).click();assert(await page.locator(".class-sections").getByRole("button",{name:section,exact:true}).getAttribute("aria-pressed")==="true","Tab selection not retained")});
 await check("classroom-results",async()=>{await page.locator(".class-sections").getByRole("button",{name:"History",exact:true}).click();await page.getByRole("button",{name:"Results",exact:true}).first().click();await page.getByRole("heading",{name:/Synthetic science review/}).waitFor()});
 await check("classroom-editor",()=>goto("/classroom?create=1"));
 await check("practice",async()=>{await page.getByRole("button",{name:/Question type guide Multiple choice/}).first().click();const dialog=page.getByRole("dialog",{name:/Question type guide/});await dialog.getByText("Try a practice example").click();const choices=dialog.getByRole("group",{name:"Practice choices"});assert(await choices.getByRole("button").count()===3,"Practice choices missing");await choices.getByRole("button",{name:"Bird",exact:true}).click();await dialog.getByRole("button",{name:"Check practice"}).click();assert((await dialog.getByRole("status").innerText()).includes("Correct"),"Practice feedback missing");await dialog.scrollIntoViewIfNeeded();await fit(dialog);const rect=await dialog.boundingBox();assert(rect.y>=-1&&rect.y+rect.height<=height+1,"Dialog vertically clipped");const closing=await dialog.getByRole("button",{name:"Close guide"}).boundingBox();assert(closing.y>=rect.y&&closing.y+closing.height<=rect.y+rect.height,"Close guide scrolled out of the practice panel");await record("practice-open");await dialog.getByRole("button",{name:"Reset practice"}).click();await page.keyboard.press("Escape")});
 await check("classic-library",()=>goto("/quizzes"));
 await check("classic-new",()=>goto("/quizzes/new"));
 await check("classic-footer",async()=>{await goto("/quizzes/"+quizId);await page.getByLabel("Quiz title",{exact:true}).waitFor();await fit(page.locator(".cq-editor-footer"));assert((await page.locator(".cq-editor-footer").boundingBox()).height<130,"Editor footer too tall");});
 await check("classic-preview",async()=>{await page.getByRole("button",{name:"Preview",exact:true}).click();const previous=page.getByRole("button",{name:"Previous question"}),next=page.getByRole("button",{name:"Next question"});for(let i=1;i<=10;i++){await fit(previous);await fit(next);assert((await page.locator(".cq-preview-progress").innerText()).includes(String(i)),"Question count missing");if(i<10)await next.click()}assert(await next.isDisabled(),"Next at final question must disable");await previous.click();});
 await check("classic-host",()=>goto("/games/"+gameId));
 await check("profile",()=>goto("/profile"));
 await check("public-library-signed-in-empty",async()=>{await goto("/library");const c=page.locator(".cq-public-empty");await c.waitFor();assert(await c.getByRole("link",{name:/Create Quiz/}).getAttribute("href")==="/classroom?create=1","Signed-in CTA should open creation")});
 await check("hero-studio",async()=>{await goto("/heroes");await page.getByRole("button",{name:"Classic",exact:true}).click();await page.locator(".studio-grid button").filter({has:page.getByRole("img",{name:"Fox",exact:true})}).click();await page.getByRole("button",{name:"Random move with Fox",exact:true}).click();await page.waitForFunction(()=>window.__reviewAudio.some(audio=>audio.currentTime>0));assert(await page.locator(".hero-voice-line").count()===0,"Visible repeated caption still exists");const status=page.locator(".cq-voice-announcement");assert((await status.boundingBox()).width<=1,"Speech status visually exposed");assert((await status.textContent()).length>0,"Speech status missing");await page.locator(".studio-stage").screenshot({path:out+"/"+tag+"-hero-speaking.png"})});
 await ctx.close();
}
}finally{await browser.close();await new Promise(r=>server.close(r));await fs.writeFile(out+"/report.json",JSON.stringify(report,null,2));}
console.log("SUMMARY",JSON.stringify({checks:report.length,overflow:report.filter(r=>r.overflow).length,unverified:report.filter(r=>r.unverified).length,errors:report.filter(r=>r.errors?.length).length}));
