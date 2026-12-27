import {chromium} from "playwright";
import fs from "node:fs/promises";
import server,{cookieValue,quizId,gameId} from "./ui-audit-fixture.mjs";
const base="http://127.0.0.1:3000", mock="http://127.0.0.1:54321";
const phase=process.env.AUDIT_PHASE||"before";
await fs.mkdir("ui-audit",{recursive:true});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({args:["--no-sandbox"]}), report=[];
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
  for(const tab of ["Classes","Gradebook","Analytics","History","Archive"])await capture("teacher-"+tab.toLowerCase(),()=>page.getByRole("button",{name:tab,exact:true}).first().click(),()=>page.getByRole("heading",{name:"Teacher desk",exact:true}).waitFor());
  await capture("teacher-results",async()=>{await page.getByRole("button",{name:"History",exact:true}).first().click();await page.getByRole("button",{name:"Results",exact:true}).first().click()},()=>page.getByRole("heading",{name:/Synthetic science review/}).waitFor());
  await capture("teacher-editor",()=>page.goto(base+"/classroom?create=1"),()=>page.getByRole("heading",{name:"Smart quiz creator",exact:true}).waitFor());
  await capture("classic-quiz-library",()=>page.goto(base+"/quizzes"),()=>page.getByRole("heading",{name:"My quizzes",exact:true}).waitFor());
  await capture("classic-new-quiz",()=>page.goto(base+"/quizzes/new"),()=>page.getByLabel("Quiz title",{exact:true}).waitFor());
  await capture("classic-edit-quiz",()=>page.goto(base+"/quizzes/"+quizId),()=>page.getByLabel("Quiz title",{exact:true}).waitFor());
  await capture("classic-editor-preview",()=>page.getByRole("button",{name:"Preview",exact:true}).click(),()=>page.getByText("Which planet is closest to the Sun?",{exact:true}).first().waitFor());
  await capture("classic-host-lobby",()=>page.goto(base+"/games/"+gameId),()=>page.getByText("000001",{exact:true}).first().waitFor());
  await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));await fs.writeFile("ui-audit/fixture-report.json",JSON.stringify(report,null,2))}
