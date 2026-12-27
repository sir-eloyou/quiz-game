import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000",style=process.env.QUIZ_PRESENTATION||"show";
const titles={quick:"Quick Play",show:"Game Show",learn:"Learning Mode"};
const path="/demo?mode=classic&presentation="+style;
await fs.mkdir("presentation-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox","--disable-webgl"]});
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});page.setDefaultTimeout(25000);
  const external=[],errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>{
   const req=r.request(),url=req.url();
   if(url.startsWith(base)&&["GET","HEAD","OPTIONS"].includes(req.method())||/^(blob|data):/.test(url))return r.continue();
   external.push(req.method()+" "+new URL(url).origin);return r.abort();
  });
  await page.goto(base+"/demos");
  await page.getByRole("heading",{name:"Presentation styles",exact:true}).waitFor();
  await page.getByRole("link",{name:titles[style]+" · Simulated classroom"}).click();
  await page.waitForURL(base+path);
  const choice=page.getByRole("region",{name:"Presentation"}).getByRole("button",{name:new RegExp("^"+titles[style])});
  await choice.waitFor();assert.equal(await choice.getAttribute("aria-pressed"),"true");
  await page.getByRole("button",{name:"50 players",exact:true}).click();
  await page.getByText(/50 ready/).waitFor();
  await page.reload();await choice.waitFor();
  assert.equal(await choice.getAttribute("aria-pressed"),"true","style persists on refresh");
  await page.getByText(/50 ready/).waitFor();
  await page.getByText("Demo · no grades saved",{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:`presentation-audit/${style}-${width}-lobby.png`});
  await page.getByRole("button",{name:/Start game/}).click();
  const total=width===1440?5:1;
  for(let round=0;round<total;round++){
   const reveal=page.getByRole("button",{name:/Reveal answers/});
   if(style!=="quick"&&round===0){
    const reading=page.locator(".show-intro").getByText(/READ FIRST/);
    await reading.waitFor();assert.equal(await reveal.isVisible(),false,"cannot reveal during reading stage");
    await page.screenshot({path:`presentation-audit/${style}-${width}-reading.png`});
   }
   await reveal.waitFor();
   assert.equal(await page.locator(".show-intro").count(),0);
   await page.getByText(/50\s*\/\s*50 answered/).waitFor();
   await reveal.click();
   const recap=page.locator(".show-recap[open]"),rank=page.locator(".rank-ceremony[open]");
   if(style==="quick"){
    assert.equal(await recap.count(),0);assert.equal(await rank.count(),0);
   }else{
    await recap.waitFor();await recap.getByText("ANSWER REVIEW",{exact:false}).waitFor();
    await recap.locator(".show-note").waitFor();
    if(round===0){await page.screenshot({path:`presentation-audit/${style}-${width}-recap.png`});
      if(style==="learn"&&width===1440){await page.waitForTimeout(7600);assert.equal(await recap.isVisible(),true,"guided review does not auto-dismiss");}
      if(style==="show"&&width===1440){await rank.waitFor({timeout:15000});}
    }
    if(await recap.isVisible())await recap.getByRole("button",{name:/Show leaderboard/}).click();
    await rank.waitFor();await rank.getByRole("button",{name:"Return to results",exact:true}).waitFor();
    assert.equal(await rank.locator(".ceremony-row").count(),50);
    const scores=(await rank.locator(".ceremony-score").allTextContents()).map(x=>Number(x.replaceAll(",","")));
    assert.deepEqual(scores,scores.slice().sort((a,b)=>b-a));
    if(round===0)await page.screenshot({path:`presentation-audit/${style}-${width}-ranks.png`});
    await rank.getByRole("button",{name:"Return to results",exact:true}).click();await rank.waitFor({state:"hidden"});
   }
   await page.locator(".round-review .round-question").waitFor();
   const board=page.locator(".round-review .rank-standings");await board.getByRole("button",{name:"Everyone",exact:true}).click();
   assert.equal(await board.locator(".rank-row").count(),50);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(round===0)await page.screenshot({path:`presentation-audit/${style}-${width}-results.png`});
   if(round+1<total)await page.getByRole("button",{name:/Next question/}).click();
  }
  if(width===1440){
   await page.getByRole("button",{name:/Show podium/}).click();
   const podium=page.locator(".podium-cinema[open]");
   if(style!=="quick"){
    await podium.waitFor();await podium.getByRole("button",{name:"Return to results",exact:true}).click();await podium.waitFor({state:"hidden"});
   }else assert.equal(await podium.count(),0);
   const awards=page.getByRole("region",{name:"Special awards",exact:true});await awards.waitFor();
   await awards.getByRole("heading",{name:"Learning summary",exact:true}).waitFor();
   assert.match(await awards.innerText(),/class accuracy · 5 graded questions/);
   await awards.getByRole("button",{name:"Sharpshooter",exact:true}).click();
   assert.match(await awards.innerText(),/\/ 5 correct/);
   await awards.scrollIntoViewIfNeeded();await page.screenshot({path:`presentation-audit/${style}-${width}-awards.png`});
   await page.getByRole("button",{name:"Play demo again",exact:true}).click();await choice.waitFor();assert.equal(await choice.getAttribute("aria-pressed"),"true");
   // Existing game-mode URLs have an independent, unchanged local history.
   await page.goto(base+"/demo?mode=classic");await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
   assert.equal(await page.getByRole("region",{name:"Presentation"}).count(),0);
   await page.getByText(/30 ready/).waitFor();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[],"no external or write request from demo");
  console.log("PASS",style,width,total,"rounds; 50 fictional seats; no remote records");
  await page.close();
 }
}finally{await browser.close()}
