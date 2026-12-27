import {chromium} from "playwright";
import fs from "node:fs/promises";
const root="http://127.0.0.1:3000", phase=process.env.AUDIT_PHASE||"before";
const report=[], browser=await chromium.launch({args:["--no-sandbox"]});
const widths=[320,375,768,1024,1440], sizes=new Set([375,1440]);
await fs.mkdir("ui-audit",{recursive:true});
const pages=[
 ["home","/"],["compare","/compare"],["join","/join?hero=ot-david"],["heroes","/heroes"],["login","/login"],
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
     await page.evaluate(()=>window.scrollTo(0,0)); 
   }
   if(name==="compare"){await page.getByRole("heading",{name:/Current design.*new design/}).waitFor();if(await page.getByRole("link",{name:"Current ↗"}).count()!==9)throw Error("Expected nine current/new route pairs");await page.getByRole("link",{name:/Try the study demo/}).waitFor()}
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
