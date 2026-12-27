import {chromium} from "playwright";
import fs from "node:fs/promises";
const root="http://127.0.0.1:3000", phase=process.env.AUDIT_PHASE||"before";
const report=[], browser=await chromium.launch({args:["--no-sandbox"]});
const widths=[320,375,768,1024,1440], sizes=new Set([375,1440]);
await fs.mkdir("ui-audit",{recursive:true});
const pages=[
 ["home","/"],["study-preview","/design-preview"],["join","/join?hero=ot-david"],["heroes","/heroes"],["login","/login"],
 ["student-signin","/student"],["student-progress-demo","/student?demo=1"],
 ["classroom-demo-lobby","/demo"],["quiz-creator-demo","/demo/creator"],
 ["class-cards-demo","/demo/classes"],["analytics-demo","/demo/analytics"],["local-mode-selection","/demo/local-play"],
 ["teacher-desk-auth-gate","/classroom"],["teacher-archive-auth-gate","/classroom?tab=archive"],
 ["teacher-create-auth-gate","/classroom?create=1"],["classic-library-auth-gate","/quizzes"],
 ["classic-editor-auth-gate","/quizzes/new"],["classic-edit-auth-gate","/quizzes/00000000-0000-4000-8000-000000000001"],
 ["classic-host-auth-gate","/games/00000000-0000-4000-8000-000000000001"],
 ["classic-player-no-seat","/play/000000"],["classroom-room-no-seat","/room/0000000?student=1"],["auth-confirm-auth-gate","/auth/confirmed"],
];
async function shot(page,width,name,errors=[]){
 await page.evaluate(()=>document.fonts.ready);
 const m=await page.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,heading:[...document.querySelectorAll("h1,h2")].slice(0,5).map(e=>e.textContent?.trim()),smallControls:[...document.querySelectorAll("button,a,input")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.height<44}).length}));
 const item={name,width,url:page.url().replace(root,""),...m,overflow:m.document>width+1,errors:[...errors]};
 report.push(item);
 if(sizes.has(width))await page.screenshot({path:`ui-audit/${phase}-${width}-${name}.png`,fullPage:true});
 console.log(JSON.stringify(item))
}
async function safe(page,width,name,errors,action){try{await action();await shot(page,width,name,errors)}catch(e){report.push({name,width,unverified:e.message,url:page.url().replace(root,"")});console.log("UNVERIFIED",name,width,e.message)}}

/* Footer regression: actual pages on portrait/landscape tablets, phones, and tall desktop. */
const footerChecks=[];
const viewportCases=[{width:1024,height:1366},{width:1366,height:1024},{width:768,height:1024},{width:390,height:844},{width:1440,height:1200}];
for(const viewport of viewportCases){
 const context=await browser.newContext({viewport,reducedMotion:"reduce",deviceScaleFactor:1});
 await context.route("**/*",route=>route.request().url().startsWith(root)||route.request().url().startsWith("data:")||route.request().url().startsWith("blob:")?route.continue():route.abort());
 const page=await context.newPage();page.setDefaultTimeout(12000);
 for(const [name,path] of [["login","/login"],["join","/join"],["student","/student"],["home-long","/"],["student-long","/student?demo=1"]]){
  await page.goto(root+path,{waitUntil:"domcontentloaded"});
  const footer=page.locator("body > .quest-credits");await footer.waitFor();await page.locator("main").waitFor();
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(300);
  const measure=()=>page.evaluate(()=>{
    const f=document.querySelector("body > .quest-credits"),r=f.getBoundingClientRect(),s=getComputedStyle(f);
    const previous=[...document.body.children].filter(e=>e!==f&&e.getBoundingClientRect().height&&getComputedStyle(e).position!=="fixed"&&getComputedStyle(e).position!=="absolute");
    const lastBottom=Math.max(0,...previous.map(e=>e.getBoundingClientRect().bottom));
    return {viewport:innerHeight,document:document.documentElement.scrollHeight,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,footerTop:r.top,footerBottom:r.bottom,footerHeight:r.height,lastBottom,mainWidth:document.querySelector("main")?.getBoundingClientRect().width??0,bottomMargin:parseFloat(s.marginBottom),position:s.position,bodyDisplay:getComputedStyle(document.body).display};
  });
  // Restore only the original two declarations to reproduce the base layout, not a mock page.
  const old=await page.addStyleTag({content:"body:not(:has(.show-room)){display:block;min-height:100vh}body:not(:has(.show-room))>.desk{width:auto;margin-block:auto}body:not(:has(.show-room))>.quest-credits{margin:0 auto 30px}"});
  const before=await measure();const prefix="ui-audit/footer-"+viewport.width+"x"+viewport.height+"-"+name;
  if(name==="login")await page.screenshot({path:prefix+"-before.png",fullPage:true});
  await old.evaluate(e=>e.remove());
  const after=await measure();
  if(name==="login"||name==="home-long")await page.screenshot({path:prefix+"-after.png",fullPage:true});
  let errors=[];
  if(after.bodyDisplay!=="flex"||after.position!=="static")errors.push("footer not in normal flex flow");
  if(Math.abs(after.mainWidth-before.mainWidth)>1)errors.push("main content width changed");
  if(after.scrollWidth>after.width+1)errors.push("horizontal overflow");
  if(after.footerTop<after.lastBottom-1)errors.push("footer overlaps page content");
  if(Math.abs(after.document-after.footerBottom-after.bottomMargin)>2)errors.push("incorrect document bottom gap");
  if(after.lastBottom+after.footerHeight+after.bottomMargin<=viewport.height+1&&Math.abs(viewport.height-after.footerBottom-after.bottomMargin)>2)errors.push("short page footer is not at viewport bottom");
  await page.emulateMedia({media:"print"});
  if(await footer.isVisible())errors.push("footer visible in print");
  await page.emulateMedia({media:"screen"});
  footerChecks.push({name,viewport,before,after,errors});console.log("FOOTER FLOW",JSON.stringify(footerChecks.at(-1)));
 }
 await context.close();
}
await fs.writeFile("ui-audit/footer-geometry.json",JSON.stringify(footerChecks,null,2));
if(footerChecks.some(c=>c.errors.length))throw Error("Footer flow regression: see footer-geometry.json");


/* Actual Join customization spacing and interactions: no class/student writes. */
for(const width of [320,390,768,1024,1314,1440]){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce",deviceScaleFactor:1});
 await context.route("**/*",r=>r.request().url().startsWith(root)||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
 const page=await context.newPage();await page.goto(root+"/join?hero=ot-ruth");
 await page.getByRole("group",{name:"Outfit color",exact:true}).waitFor();
 const metric=await page.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};const section=document.querySelector(".join-fields section[aria-label='Pick your character']");return {section:rect(section),preview:rect(section.querySelector(".hero-preview")),roster:rect(section.querySelector(".hero-roster")),custom:rect(section.querySelector(".hero-customization")),swatches:[...section.querySelectorAll(".hero-color-swatch")].map(rect),overflow:document.documentElement.scrollWidth>innerWidth+1}});
 if(metric.overflow||metric.custom.y<Math.max(metric.preview.bottom,metric.roster.bottom)-1||metric.swatches.length!==8||metric.swatches.some(r=>r.width<40||r.height<44||Math.abs(r.width-metric.swatches[0].width)>1))throw Error("Join customization geometry "+JSON.stringify({width,metric}));
 if(width>=820&&(Math.abs(metric.custom.width-metric.section.width)>1||Math.abs(metric.preview.y-metric.roster.y)>2||new Set(metric.swatches.map(r=>Math.round(r.y))).size!==1))throw Error("Desktop two-column customization "+width);
 await page.getByRole("button",{name:"Outfit color Blue",exact:true}).click();await page.getByRole("button",{name:"Outfit color Blue",exact:true,pressed:true}).waitFor();
 await page.screenshot({path:"ui-audit/join-customization-"+width+".png",fullPage:true});await context.close();console.log("JOIN CUSTOMIZATION",width,JSON.stringify(metric));
}
for(const width of widths){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
 await context.route("**/*",route=>route.request().url().startsWith(root)||route.request().url().startsWith("data:")||route.request().url().startsWith("blob:")?route.continue():route.abort());
 const page=await context.newPage();page.setDefaultTimeout(8000);let errors=[];page.on("pageerror",e=>errors.push(e.message));
 for(const [name,path] of pages){
  errors=[];
  await safe(page,width,name,errors,async()=>{
   await page.goto(root+path,{waitUntil:"domcontentloaded"});
   if(name==="home"){
     const footer=page.getByRole("contentinfo",{name:"Covenant Quest site footer"});
     await footer.waitFor();
     if(await footer.getByRole("link").count()!==7) throw Error("Expected 7 footer links");
     const links=await footer.getByRole("link").evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,href:n.getAttribute("href"),width:n.getBoundingClientRect().width})));
     if(links.some(n=>n.height<44||n.width<44)) throw Error("Footer link touch target smaller than 44 px");
     if(!links.some(n=>n.href==="mailto:angelobcaringal@gmail.com")||!links.some(n=>n.href==="https://github.com/sir-eloyou/quiz-game")) throw Error("Footer contact links missing");
     if(await footer.getByText("Angelo Caringal",{exact:true}).count()!==1) throw Error("Footer credit missing");
     await page.evaluate(()=>document.fonts.ready);
     await footer.scrollIntoViewIfNeeded();
     await footer.screenshot({path:`ui-audit/footer-${width}.png`});
     console.log("FOOTER",width,JSON.stringify(links));
     if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error("Footer creates horizontal overflow");
     await footer.getByRole("link",{name:"Hero Studio"}).focus();
     if(!await footer.getByRole("link",{name:"Hero Studio"}).evaluate(e=>e===document.activeElement))throw Error("Footer focus not available");
     if(await footer.getByRole("link",{name:"My progress"}).count()!==1)throw Error("Production footer progress link missing");
     if(await footer.getByText("Design review candidate",{exact:true}).count()!==0)throw Error("Production footer contains review-only copy");
     await page.evaluate(()=>window.scrollTo(0,0)); 
   }
   if(name==="classroom-demo-lobby") await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor({timeout:12000});
   else if(name==="student-progress-demo") await page.locator("main").waitFor();
   else await page.locator("main").waitFor({timeout:12000});
   // Allow the initial fonts and deterministic local state hydration, not a production request.
   await page.waitForTimeout(400)
  })
 }
 for(const mode of ["Classic","Racing Mode","Boss Battle","Tug of War"]){
  let slug=mode.toLowerCase().replaceAll(" ","-");
  await safe(page,width,"local-"+slug+"-question",errors,async()=>{await page.goto(root+"/demo/local-play");await page.getByRole("button",{name:new RegExp("^"+mode+"\\b")}).first().click();await page.getByRole("button",{name:"Start "+mode,exact:true}).click();await page.getByRole("button",{name:"Mercury",exact:true}).waitFor()});
  await safe(page,width,"local-"+slug+"-reveal",errors,async()=>{await page.getByRole("button",{name:"Mercury",exact:true}).click(); if(mode==="Tug of War"){await page.getByRole("button",{name:"Pass to Tide →"}).click();await page.getByRole("button",{name:"Ready",exact:true}).click();await page.getByRole("button",{name:"Venus",exact:true}).click()} await page.getByRole("button",{name:"Next question →"}).waitFor()});
  await safe(page,width,"local-"+slug+"-results",errors,async()=>{await page.getByRole("button",{name:"Next question →"}).click();if(mode==="Tug of War"){await page.getByRole("button",{name:"Ready",exact:true}).click();await page.getByRole("button",{name:"4",exact:true}).click();await page.getByRole("button",{name:"Pass to Tide →"}).click();await page.getByRole("button",{name:"Ready",exact:true}).click();}await page.getByRole("button",{name:"5",exact:true}).click();await page.getByRole("button",{name:"Finish →"}).click();await page.getByText("Local practice only; no grades submitted.").waitFor()});
  if(sizes.has(width)){
   await safe(page,width,"classroom-"+slug+"-lobby",errors,async()=>{await page.goto(root+"/demo?mode="+({Classic:"classic","Racing Mode":"racing","Boss Battle":"boss","Tug of War":"tug"}[mode]));await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();await page.getByRole("button",{name:mode,exact:true}).waitFor()});
   await safe(page,width,"classroom-"+slug+"-question",errors,async()=>{await page.getByRole("button",{name:/Start game/}).click();await page.getByRole("button",{name:/Reveal answers/}).waitFor({timeout:18000})});
   await safe(page,width,"classroom-"+slug+"-reveal",errors,async()=>{await page.getByRole("button",{name:/Reveal answers/}).click();await page.getByRole("button",{name:/Next question/}).waitFor()});
   await safe(page,width,"classroom-"+slug+"-podium",errors,async()=>{for(let i=0;i<4;i++){await page.getByRole("button",{name:/Next question/}).click();await page.getByRole("button",{name:/Reveal answers/}).waitFor({timeout:18000});await page.getByRole("button",{name:/Reveal answers/}).click()}await page.getByRole("button",{name:/Show podium/}).click();await page.getByRole("button",{name:"Play demo again"}).waitFor()});
  }
 }
 await context.close()
}
await browser.close();await fs.writeFile("ui-audit/report.json",JSON.stringify(report,null,2));
