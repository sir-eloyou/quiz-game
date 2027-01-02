import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright";
const base="http://127.0.0.1:"+(process.env.PORT||3000);
const topics=["Come, Follow Me 2027","Science","History"];
const library=Array.from({length:30},(_,i)=>({
 code:"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0"),
 title:topics[i%3]+" | "+["Matthew 4 & Luke 4–5","Planets and stars","Ancient cities"][i%3]+" · Lesson "+(i+1),
 count:15,access:"public"
}));
library.push({code:"00000000-0000-4000-8000-000000000099",title:"Private fixture",count:5,access:"private"});
const server=createServer((req,res)=>{
 res.setHeader("Access-Control-Allow-Origin",req.headers.origin||"*");
 res.setHeader("Access-Control-Allow-Headers","*");
 res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");
 res.setHeader("Content-Type","application/json");
 if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
 const path=new URL(req.url,"http://localhost").pathname;
 const body=path.endsWith("/quest_access")?library:path.endsWith("/quest_live_activity")?{items:[]}:null;
 res.end(JSON.stringify(body));
});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const out=process.env.PROOF_DIR||"/tmp/quest-preview-proof";mkdirSync(out,{recursive:true});
try{
 for(const width of [320,390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/");
  const shelf=page.locator(".home-public");
  await shelf.getByRole("heading",{name:"Public quizzes"}).waitFor();
  await shelf.locator(".home-public-card").first().waitFor();
  assert.equal(await shelf.locator(".home-public-card").count(),30);
  assert.equal(await shelf.getByText("Private fixture").count(),0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"home overflow "+width);
  await shelf.getByRole("button",{name:"Science",exact:true}).click();
  assert.equal(await shelf.locator(".home-public-card").count(),10);
  await shelf.getByLabel("Search quizzes").fill("Lesson 20");
  assert.equal(await shelf.locator(".home-public-card").count(),1);
  await shelf.getByLabel("Search quizzes").fill("");
  await shelf.getByRole("button",{name:"All topics"}).click();
  const card=shelf.locator(".home-public-card").first();
  assert.equal(await card.getByRole("link",{name:"Study guide"}).getAttribute("href"),"/study/"+library[0].code);
  if(width===390||width===1366){await shelf.scrollIntoViewIfNeeded();await page.screenshot({path:out+"/home-public-"+width+".png"});}
  await card.getByRole("link",{name:/Try quiz/}).click();
  await page.getByRole("heading",{name:"Choose your hero"}).waitFor();
  await page.getByLabel("Nickname").fill("Sunny Owl");
  await page.getByRole("button",{name:/Next: Choose a Quiz/}).click();
  await page.getByRole("heading",{name:"Choose a Quiz"}).waitFor();
  const list=page.getByRole("group",{name:"Public quizzes"});
  await list.locator(".match-quiz-card").first().waitFor();
  const selected=list.locator('[data-selected="true"]');
  assert.equal(await selected.count(),1);
  assert.equal(await selected.getAttribute("aria-pressed"),"true");
  const dims=await selected.evaluate(el=>{
   const b=el.getBoundingClientRect(),m=el.querySelector(".match-home-quiz-meta").getBoundingClientRect();
   return {bottom:b.bottom-m.bottom, width:b.width,meta:m.right<=b.right};
  });
  assert(dims.bottom>=10&&dims.meta,"badge padding "+width+" "+JSON.stringify(dims));
  const scroll=await list.evaluate(el=>el.scrollHeight>el.clientHeight);
  assert(scroll,"long quiz list scrolls "+width);
  await page.getByLabel("Search public quizzes").fill("Ancient cities");
  assert.equal(await list.locator(".match-quiz-card:visible").count(),10);
  await page.getByLabel("Search public quizzes").fill("nothing matches");
  assert(await list.getByText("No quizzes match your search.").isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"match overflow "+width);
  await page.goto(base+"/study/"+library[0].code);
  await page.getByText("GENERAL STUDY GUIDE").waitFor();
  assert((await page.getByRole("link",{name:/Try quiz/}).getAttribute("href")).includes(library[0].code));
  await ctx.close();
  console.log("PASS homepage cards, filters, guided flow, card padding, scroll, study",width);
 }
 const ctx=await browser.newContext(),page=await ctx.newPage();
 await page.goto(base+"/tv");
 await page.getByLabel("TV code").fill("123456");
 await page.getByRole("button",{name:"Open TV"}).click();
 await page.waitForURL("**/tv/123456");
 await page.getByText(/TV link is unavailable/).waitFor();
 await ctx.close();console.log("PASS six-digit TV entry");
}finally{await browser.close();await new Promise(r=>server.close(r))}
