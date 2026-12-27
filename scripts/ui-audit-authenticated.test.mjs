import {chromium} from "playwright";
import fs from "node:fs/promises";
import server,{cookieValue,quizId,gameId} from "./ui-audit-fixture.mjs";
const base="http://127.0.0.1:3000", mock="http://127.0.0.1:54321";
const phase=process.env.AUDIT_PHASE||"before";
await fs.mkdir("ui-audit",{recursive:true});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({args:["--no-sandbox"]}), report=[];
// Capture the exact Gradebook panel in the read-only fixture, before/after the chart change.
async function inspectGradebook(page,width,context){
 const heading=page.getByRole("heading",{name:"Class insights",exact:true});
 await heading.waitFor();
 const classSelect=page.locator("select").filter({has:page.getByRole("option",{name:"Fixture class",exact:true})});await classSelect.selectOption({label:"Fixture class"});
 await page.evaluate(()=>document.fonts.ready);
 const panel=page.getByRole("region",{name:"Class insights",exact:true});
 const hasCharts=await panel.count()===1;
 const classicLink=page.getByRole("link",{name:"Classic quizzes ↗",exact:true});
 if(await classicLink.count()!==1)throw Error("Classic quiz shortcut duplicated or missing");
 if(await page.locator(".quest-classic-quick-link").count()===1){
  const box=await classicLink.boundingBox();
  if(!box||box.height<44||!await classicLink.isVisible()||await classicLink.getAttribute("href")!=="/quizzes")throw Error("Classic quiz shortcut unreadable or wrong route");
 }
 if(!hasCharts){
  const book=heading.locator("..");
  await book.screenshot({path:`ui-audit/gradebook-insights-${width}-before.png`});
  console.log("GRADEBOOK BASELINE",width);return;
 }
 const monthly=panel.getByRole("region",{name:"Monthly score trend"});
 const sections=panel.getByRole("region",{name:"All attempts by section"});
 const needs=panel.getByRole("region",{name:"Below 75%"});
 await monthly.waitFor();await sections.waitFor();await needs.waitFor();
 const rows=monthly.getByRole("listitem");
 const months=await rows.allTextContents();
 if(months.length!==2||!months[0].includes("Nov")||!months[0].includes("0.0%")||!months[1].includes("Dec")||!months[1].includes("50.0%"))throw Error("Wrong monthly score data: "+months.join(" | "));
 for(const [name,value] of [["Fixture class","25.0%"],["Fixture other section","100.0%"],["Fixture no graded results","No graded attempts"]]){
  const row=sections.getByRole("listitem").filter({hasText:name});
  if(await row.count()!==1||!(await row.innerText()).includes(value))throw Error("Wrong section value: "+name);
 }
 if(!(await needs.innerText()).includes("Sample Student B")||!(await needs.innerText()).includes("0.0%")||!await needs.getByText("1 student",{exact:true}).isVisible())throw Error("Below-75 list does not match fixture");
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error("Gradebook chart horizontal overflow");
 await panel.screenshot({path:`ui-audit/gradebook-insights-${width}-after.png`});
 await page.locator("input[type=date]").first().fill("2026-12-01");
 await page.waitForTimeout(150);
 if(await monthly.getByRole("listitem").count()!==1||!(await monthly.innerText()).includes("50.0%"))throw Error("Single-month monthly chart must show actual visible value");
 const bar=monthly.locator("[data-chart-value='50.0%']");
 if(await bar.count()!==1||!(await bar.boundingBox())?.height)throw Error("Single-month bar not visible");
 await panel.screenshot({path:`ui-audit/gradebook-insights-${width}-one-month.png`});
 await page.locator("input[type=date]").first().fill("");
 await classSelect.selectOption({label:"Fixture no graded results"});
 if(!(await monthly.innerText()).includes("No graded attempts")||!await needs.getByText("0 students",{exact:true}).isVisible())throw Error("No-data state not distinguishable");
 await classSelect.selectOption({label:"Fixture class"});
 console.log("GRADEBOOK CHARTS",width,JSON.stringify({months,sectionCount:await sections.getByRole("listitem").count(),overflow:false,singleMonth:true,threshold:true,noData:true}));
}

try {
 for(const width of [320,375,768,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  await context.route("**/*",route=>route.request().url().startsWith(base)||route.request().url().startsWith(mock)||route.request().url().startsWith("data:")||route.request().url().startsWith("blob:")?route.continue():route.abort());
  const page=await context.newPage();page.setDefaultTimeout(8000);
  let errors=[];page.on("pageerror",e=>errors.push(e.message));
  async function capture(name,action,expect){
   errors=[];
   try {await action();await page.locator("main").waitFor();if(expect)await expect();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(500);
    const result=await page.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,heading:[...document.querySelectorAll("h1,h2")].slice(0,5).map(e=>e.textContent?.trim())}));
    report.push({name,width,url:page.url().replace(base,""),...result,overflow:result.document>width+1,errors:[...errors]});
    if([375,1440].includes(width))await page.screenshot({path:`ui-audit/${phase}-${width}-${name}.png`,fullPage:true});
    console.log("FIXTURE",name,width,JSON.stringify(result));
   }catch(e){report.push({name,width,unverified:e.message,url:page.url().replace(base,"")});console.log("UNVERIFIED FIXTURE",name,width,e.message)}
  }
  await capture("login-form",()=>page.goto(base+"/login"),()=>page.getByRole("heading",{name:"Welcome back, quizmaster"}).waitFor());
  await context.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  await capture("teacher-desk",()=>page.goto(base+"/classroom"),()=>page.getByRole("heading",{name:"Synthetic science review",exact:true}).waitFor());
  for(const tab of ["Classes","Gradebook","Analytics","History","Archive"]){await capture("teacher-"+tab.toLowerCase(),()=>page.getByRole("button",{name:tab,exact:true}).first().click(),()=>page.getByRole("heading",{name:"Teacher desk",exact:true}).waitFor());if(tab==="Gradebook")await inspectGradebook(page,width,context);}
  await capture("teacher-results",async()=>{await page.getByRole("button",{name:"History",exact:true}).first().click();await page.getByRole("button",{name:"Results",exact:true}).first().click()},()=>page.getByRole("heading",{name:/Synthetic science review/}).waitFor());
  await capture("teacher-editor",()=>page.goto(base+"/classroom?create=1"),()=>page.getByPlaceholder("Name your quiz",{exact:true}).waitFor());
  await capture("classic-quiz-library",()=>page.goto(base+"/quizzes"),()=>page.getByRole("heading",{name:"My quizzes",exact:true}).waitFor());
  await capture("classic-new-quiz",()=>page.goto(base+"/quizzes/new"),()=>page.getByLabel("Quiz title",{exact:true}).waitFor());
  await capture("classic-edit-quiz",()=>page.goto(base+"/quizzes/"+quizId),()=>page.getByLabel("Quiz title",{exact:true}).waitFor());
  await capture("classic-editor-preview",()=>page.getByRole("button",{name:"Preview",exact:true}).click(),()=>page.getByText("Which planet is closest to the Sun?",{exact:true}).first().waitFor());
  await capture("classic-host-lobby",()=>page.goto(base+"/games/"+gameId),()=>page.getByText("000001",{exact:true}).first().waitFor());
  await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));await fs.writeFile("ui-audit/fixture-report.json",JSON.stringify(report,null,2))}
