import {chromium} from "playwright";
import assert from "node:assert/strict";
import {PASSAGES,COURSE_NAMES,optionsFor} from "../src/app/design-preview/doctrinalMastery.ts";
const browser=await chromium.launch({args:["--no-sandbox","--disable-webgl"]}),root="http://127.0.0.1:3000";
try{
for(const width of [320,375,768,1024,1440]){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
 await context.route("**/*",r=>r.request().url().startsWith(root)&&["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
 const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(root+"/design-preview?track=verse");
 await page.getByRole("heading",{name:"Verse Mastery",exact:true}).waitFor();
 const roster=page.getByRole("group",{name:"Doctrinal mastery passages"});
 const modes=page.getByRole("group",{name:"Study modes"});
 const courses=page.getByRole("group",{name:"Seminary courses"});
 const progress=page.getByRole("progressbar",{name:"Overall mastery progress"});
 const choices=page.getByRole("group",{name:"Recall options"});
 async function fits(){await page.evaluate(()=>document.fonts.ready);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow "+width)}
 for(const course of COURSE_NAMES){
   await courses.getByRole("button",{name:new RegExp("^"+course)}).click();
   assert.equal(await roster.getByRole("button").count(),24);
   await page.getByRole("heading",{name:PASSAGES[course][0].reference,exact:true}).waitFor();
   await fits();
   if(width===375||width===1440)await page.screenshot({path:`mastery-${course.replaceAll(" ","-")}-${width}.png`,fullPage:true});
 }
 await courses.getByRole("button",{name:/^Old Testament/}).click();
 await page.getByRole("button",{name:"Mark studied",exact:true}).click();
 await page.getByRole("button",{name:"Studied ✓",exact:true}).waitFor();
 await modes.getByRole("button",{name:/^Recall meaning/}).click();
 const item=PASSAGES["Old Testament"][0];const wrong=optionsFor("Old Testament",item,"meaning").find(o=>o.id!==item.id);
 await choices.getByText(wrong.label,{exact:true}).click();
 await page.getByText("Keep practicing.",{exact:true}).waitFor();
 await modes.getByRole("button",{name:/^Review missed/}).click();
 assert.equal(await roster.getByRole("button").count(),1);
 await choices.getByText(item.meaning,{exact:true}).click();
 await page.getByText("Correct!",{exact:true}).waitFor();
 await modes.getByRole("button",{name:/^Recall reference/}).click();
 await choices.getByText(item.reference,{exact:true}).click();
 await page.getByText("Correct!",{exact:true}).waitFor();
 assert.equal(await progress.getAttribute("value"),"1");
 await fits();if(width===375||width===1440)await page.screenshot({path:`mastery-recall-${width}.png`,fullPage:true});
 await page.reload();await page.getByRole("heading",{name:"Verse Mastery",exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelector('progress[aria-label="Overall mastery progress"]')?.value===1);
 await page.getByRole("textbox",{name:"Find a reference"}).fill("Malachi");
 assert.equal(await roster.getByRole("button").count(),2);
 await page.getByRole("button",{name:"Reset mastery progress"}).click();await page.getByRole("button",{name:"Keep progress"}).click();assert.equal(await progress.getAttribute("value"),"1");
 await page.getByRole("button",{name:"Reset mastery progress"}).click();await page.getByRole("button",{name:"Confirm reset"}).click();assert.equal(await progress.getAttribute("value"),"0");
 await fits();assert.deepEqual(errors,[]);await context.close();console.log("PASS all four courses, 96 cards, study, wrong+review, recall, persistence, reset and responsive at",width);
}
}finally{await browser.close()}
