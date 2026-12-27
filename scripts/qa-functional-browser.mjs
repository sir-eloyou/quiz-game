import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { mkdir,readFile,writeFile } from "node:fs/promises";
import ExcelJS from "exceljs";
const { Workbook } = ExcelJS;
import fixture,{cookieValue} from "./ui-audit-fixture.mjs";
const base="http://127.0.0.1:3000", mock="http://127.0.0.1:54321";
await mkdir("qa-results",{recursive:true});
await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({headless:true}), result=[];
async function check(name,width,test){
 const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true,reducedMotion:"reduce"});
 await ctx.route("**/*",route=>/^(data:|blob:)/.test(route.request().url())||route.request().url().startsWith(base)||route.request().url().startsWith(mock)?route.continue():route.abort());
 const page=await ctx.newPage();page.setDefaultTimeout(12000);
 try{await test(page,ctx);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:`qa-results/${name}-${width}.png`,fullPage:true});result.push({name,width,result:"pass"});console.log("PASS",name,width)}
 catch(e){result.push({name,width,result:"fail",error:e.message});await page.screenshot({path:`qa-results/${name}-${width}-failed.png`,fullPage:true}).catch(()=>{});console.error("FAIL",name,width,e.message)}
 finally{await ctx.close()}
}
try{
 for(const width of [390,1440]){
  await check("roster-demo",width,async page=>{
   await page.goto(base+"/demo/classes");await page.getByPlaceholder("Grade 7 – Rizal").fill("Fictional QA class");
   await page.getByRole("button",{name:"ID, name and PIN",exact:true}).click();
   await page.getByLabel("Student list").fill("0099, Fictional Student A, 001239\n0002, Fictional Student B, 024579");
   await page.getByRole("button",{name:"Preview students"}).click();await page.getByText("Preview · 2 new students").waitFor();
   await page.getByRole("button",{name:"Save class",exact:true}).click();await page.getByRole("heading",{name:"2 students",exact:true}).waitFor();
   const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download logins (.xlsx)"}).click()]);const path=await download.path();
   const book=new Workbook();await book.xlsx.readFile(path);const rows=book.worksheets[0].getSheetValues();
   assert.ok(rows.some(row=>row?.includes("0099")&&row?.includes("001239")),"leading zero XLSX export");
   await page.getByRole("button",{name:"Hide all PINs"}).click();await page.getByLabel("Find student").fill("0099");await page.getByText("Fictional Student A",{exact:true}).waitFor();assert.equal(await page.getByText("Fictional Student B",{exact:true}).count(),0);
  });
  await check("creator-demo",width,async page=>{
   await page.goto(base+"/demo/creator");await page.getByRole("button",{name:"Generate locally"}).click();await page.getByRole("heading",{name:"Review questions"}).waitFor();
   await page.getByRole("button",{name:/Add to quiz/}).click();await page.getByRole("heading",{name:/Practice quiz/}).waitFor();
   await page.getByRole("button",{name:"Excel",exact:true}).click();
   const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download Excel template"}).click()]);const path=await download.path();
   const book=new Workbook();await book.xlsx.readFile(path);assert.ok(book.worksheets[0].rowCount>=4);
   await page.getByLabel("Import questions (.xlsx)").setInputFiles({name:"qa-template.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:await readFile(path)});
   await page.getByRole("heading",{name:"Review questions"}).waitFor();
   await page.getByRole("button",{name:/Add to quiz/}).click();await page.getByRole("heading",{name:/Practice quiz/}).waitFor();
   await page.getByRole("button",{name:"Question bank",exact:true}).click();await page.getByLabel("Search question bank").fill("closest");
   await page.getByRole("button",{name:/Which planet is closest/}).first().click();await page.getByRole("button",{name:/Add to quiz/}).click();
  });
  await check("teacher-report-fixture",width,async(page,ctx)=>{
   await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
   await page.goto(base+"/classroom");await page.getByRole("heading",{name:"Synthetic science review",exact:true}).waitFor();
   await page.getByRole("button",{name:"History",exact:true}).first().click();await page.getByRole("button",{name:"Results",exact:true}).first().click();
   await page.getByRole("heading",{name:/Synthetic science review/}).waitFor();
   const [excel]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Excel",exact:true}).first().click()]);
   const book=new Workbook();await book.xlsx.readFile(await excel.path());assert.ok(book.worksheets[0].rowCount>=2);
   const [csv]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"CSV",exact:true}).first().click()]);
   const rows=await readFile(await csv.path(),"utf8");assert.ok(rows.includes("Sample Student")||rows.includes("Student ID"));
  });
  for(const mode of ["classic","racing","boss","tug"])await check("fifty-demo-"+mode,width,async page=>{
   await page.goto(base+"/demo?mode="+mode);await page.getByRole("button",{name:"50 players",exact:true}).click();await page.getByText("50 ready · 5 questions").waitFor();
   await page.getByRole("button",{name:/Start game/}).click();await page.getByRole("button",{name:/Reveal answers/}).waitFor({timeout:20000});
   await page.getByRole("button",{name:"Pause",exact:true}).click();await page.getByRole("button",{name:"Resume",exact:true}).waitFor();await page.reload();await page.getByRole("button",{name:"Resume",exact:true}).waitFor();await page.getByRole("button",{name:"Resume",exact:true}).click();
   for(let i=0;i<5;i++){if(i>0){await page.getByRole("button",{name:/Next question/}).click();await page.getByRole("button",{name:/Reveal answers/}).waitFor({timeout:18000})}await page.getByRole("button",{name:/Reveal answers/}).click()}
   await page.getByRole("button",{name:/Show podium/}).click();await page.getByRole("button",{name:"Play demo again"}).waitFor();
  });
 }
}finally{await browser.close();fixture.close();await writeFile("qa-results/browser-functional.json",JSON.stringify(result,null,2));}
assert.ok(result.every(x=>x.result==="pass"),"Some browser checks failed; review report");
