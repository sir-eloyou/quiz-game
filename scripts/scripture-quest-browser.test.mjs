import {chromium} from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import {quests,QUEST_PROGRESS_KEY} from "../src/app/design-preview/scriptureQuestData.ts";
await fs.mkdir("scripture-quest-preview",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const base="http://127.0.0.1:3000",url=base+"/design-preview?track=quests";
try{
 for(const width of [320,375,768,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  await context.route("**/*",route=>route.request().url().startsWith(base)||route.request().url().startsWith("data:")||route.request().url().startsWith("blob:")?route.continue():route.abort());
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
  async function fits(){await page.evaluate(()=>document.fonts.ready);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow "+width)}
  async function capture(name){await fits();await page.screenshot({path:`scripture-quest-preview/${width}-${name}.png`,fullPage:true})}
  await page.goto(url);await page.getByRole("heading",{name:"Scripture Quests",exact:true}).waitFor();await capture("map");
  for(let qi=0;qi<quests.length;qi++){
   const q=quests[qi];await page.getByRole("button",{name:"Start "+q.title,exact:true}).click();
   await page.getByRole("heading",{name:"Before you begin"}).waitFor();assert.equal(await page.locator("a[href^='https://www.churchofjesuschrist.org/study/scriptures/']").count(),q.reading.length);
   if(qi===2)await capture("nephi-introduction");
   await page.getByRole("button",{name:/Explore the story/}).click();
   for(let ci=0;ci<q.challenges.length;ci++){
    const c=q.challenges[ci];await page.getByRole("heading",{name:c.prompt,exact:true}).waitFor();
    const options=page.getByRole("group",{name:c.kind==="order"?"Events":"Answer choices"}).getByRole("button");
    assert.equal(await page.getByRole("button",{name:"Check answer"}).isDisabled(),true);
    if(qi===0&&ci===0){for(const n of [...c.correct].reverse())await options.nth(n).click();await page.getByRole("button",{name:"Check answer"}).click();await page.getByText("Good try. Let's review.").waitFor();await page.getByRole("button",{name:"Try again"}).click();assert.equal(await page.getByRole("button",{name:"Check answer"}).isDisabled(),true)}
    if(c.kind==="order"){for(const n of c.correct)await options.nth(n).click();if(qi===0&&ci===0){await page.getByRole("button",{name:"Undo last"}).click();await options.nth(c.correct.at(-1)).click();await capture("ordering")}}
    else await options.nth(c.correct).click();
    await page.getByRole("button",{name:"Check answer"}).click();await page.getByRole("status").getByText("Correct!",{exact:true}).waitFor();
    await page.getByRole("button",{name:ci===q.challenges.length-1?"Continue to ponder":"Next challenge"}).click();
    if(qi===0&&ci===0){await page.reload();await page.getByRole("button",{name:"Resume "+q.title,exact:true}).click();await page.getByRole("button",{name:/Resume challenges/}).click();await page.getByRole("heading",{name:q.challenges[1].prompt,exact:true}).waitFor()}
   }
   await page.getByRole("heading",{name:"A moment to ponder"}).waitFor();
   await page.getByRole("textbox",{name:"Private temporary note (optional)"}).fill("synthetic-not-stored");
   if(qi===2)await capture("ponder");
   await page.getByRole("button",{name:"Skip reflection & finish"}).click();
   await page.getByRole("heading",{name:"Quest complete!"}).waitFor();
   assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes("synthetic-not-stored"))),false);
   if(qi===3)await capture("completion");
   await page.getByRole("button",{name:"Back to quest map"}).click();
  }
  await page.reload();await page.getByRole("button",{name:"Review "+quests[0].title,exact:true}).waitFor();
  const data=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),QUEST_PROGRESS_KEY);
  assert.equal(Object.values(data).filter(p=>p.complete).length,4);
  await page.getByRole("button",{name:"Review "+quests[0].title,exact:true}).click();await page.getByRole("button",{name:/Review challenges/}).click();
  await page.getByRole("heading",{name:quests[0].challenges[0].prompt,exact:true}).waitFor();
  assert.equal(await page.getByText("160 XP",{exact:true}).count(),1);
  assert.deepEqual(errors,[]);await context.close();console.log("Scripture Quests passed at "+width);
 }
}finally{await browser.close()}
