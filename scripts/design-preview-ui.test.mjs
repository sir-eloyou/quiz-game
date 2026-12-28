import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({args:["--no-sandbox"]});
try{
 for(const width of [320,375,768,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const base="http://127.0.0.1:3000";
  await page.goto(base);
  await page.getByRole("navigation",{name:"Explore",exact:true}).getByRole("link",{name:"Demos",exact:true}).click();
  await page.getByRole("link",{name:/^Scripture study preview/}).click();
  await page.getByRole("heading",{name:/Seek wisdom/}).waitFor();
  async function fits(){await page.evaluate(()=>document.fonts.ready);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow "+width)}
  await fits();
  assert.equal(await page.getByText("Vibecoded by Angelo Caringal",{exact:true}).count(),1);
  assert.equal(await page.getByRole("link",{name:"angelobcaringal@gmail.com"}).getAttribute("href"),"mailto:angelobcaringal@gmail.com");
  await page.screenshot({path:`covenant-arena-${width}.png`,fullPage:true});
  await page.getByRole("button",{name:"Choose hero",exact:true}).click();
  for(const [cat,n] of [["Old Testament",12],["New Testament",12],["Book of Mormon",8],["Classic",20]]){
    await page.getByRole("button",{name:new RegExp("^"+cat)}).click();
    assert.equal(await page.locator(`[aria-label="${cat} heroes"] button`).count(),n);
    await fits();
  }
  await page.getByRole("button",{name:/^Book of Mormon/}).click();
  await page.getByRole("button",{name:"Nephi",exact:true}).click();
  await page.screenshot({path:`covenant-heroes-${width}.png`,fullPage:true});
  await page.getByRole("button",{name:"Use Nephi in trial"}).click();
  await page.getByRole("button",{name:/Racing Mode/}).click();
  await page.getByRole("button",{name:/Start practice/}).click();
  await page.getByText("Race distance",{exact:true}).waitFor();
  await page.getByRole("button",{name:"B Mars"}).click();
  await page.getByText("Correct!",{exact:true}).waitFor();
  await fits();
  await page.screenshot({path:`covenant-practice-${width}.png`,fullPage:true});
  await page.getByRole("button",{name:"Next question"}).click();
  await page.getByRole("button",{name:"A Mercury"}).click();
  await page.getByText("Good try!",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Next question"}).click();
  await page.getByRole("button",{name:"A The Moon"}).click();
  await page.getByRole("button",{name:"See results"}).click();
  await page.getByText("You answered 2 of 3 questions correctly. No scores were saved.").waitFor();
  await page.getByRole("button",{name:"Arena",exact:true}).last().click();
  await page.getByRole("button",{name:/Scripture Quests/}).click();
  await page.getByRole("button",{name:"Start Across the Jordan",exact:true}).click();
  await page.getByRole("button",{name:/Explore the story/}).click();
  const options=page.getByRole("group",{name:"Events"}).getByRole("button");
  for(const n of [0,1,2])await options.nth(n).click();
  await page.getByRole("button",{name:"Check answer"}).click();
  await page.getByRole("button",{name:"Try again"}).click();
  for(const n of [1,2,0])await options.nth(n).click();
  await page.getByRole("button",{name:"Check answer"}).click();
  await page.getByRole("button",{name:"Next challenge"}).click();
  await page.getByRole("heading",{name:"What did the people watch for before following?"}).waitFor();
  await fits();
  await page.screenshot({path:`covenant-quest-${width}.png`,fullPage:true});
  await page.getByRole("button",{name:"Quest map"}).click();
  await page.getByRole("button",{name:"Back to arena"}).click();
  await page.getByRole("button",{name:/Verse Mastery/}).click();
  await page.getByRole("group",{name:"Seminary courses"}).getByRole("button",{name:/^New Testament/}).click();
  await page.getByRole("heading",{name:"Matthew 5:14–16",exact:true}).waitFor();
  await page.getByRole("button",{name:"Mark studied",exact:true}).click();
  await page.getByRole("group",{name:"Study modes"}).getByRole("button",{name:/^Recall meaning/}).click();
  await page.getByRole("group",{name:"Recall options"}).getByText("Let good actions reflect faith and lead others toward God.",{exact:true}).click();
  await page.getByText("Correct!",{exact:true}).waitFor();
  await fits();
  await page.screenshot({path:`covenant-verse-${width}.png`,fullPage:true});
  await page.getByRole("button",{name:"Back to arena"}).click();
  await page.getByRole("button",{name:/Ponder & Apply/}).click();
  await page.getByRole("button",{name:"Book of Mormon",exact:true}).click();
  await page.getByRole("textbox").fill("A small practice reflection");
  await page.getByRole("button",{name:"Mark reflected"}).click();
  await page.getByRole("status").getByText("Reflection marked in this temporary trial.").waitFor();
  await fits();
  await page.screenshot({path:`covenant-ponder-${width}.png`,fullPage:true});
  assert(!await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes("A small practice reflection"))));
  await page.getByRole("link",{name:"Back to Covenant Quest",exact:true}).click();
  await page.getByRole("navigation",{name:"Explore",exact:true}).getByRole("link",{name:"Demos",exact:true}).waitFor();
  for(const [title,heading] of [["Scripture Quests","Scripture Quests"],["Verse Mastery","Verse Mastery"],["Ponder & Apply","Ponder & Apply"]]){await page.getByRole("navigation",{name:"Explore",exact:true}).getByRole("link",{name:"Demos",exact:true}).click();await page.getByRole("link",{name:new RegExp("^"+title.replace("&","\\&"))}).click();await page.getByRole("heading",{name:heading,exact:true}).waitFor();await fits();await page.getByRole("link",{name:"Back to Covenant Quest",exact:true}).click();}
  assert.deepEqual(errors,[]);console.log("Trial verified at "+width);
  await context.close();
 }
}finally{await browser.close()}
