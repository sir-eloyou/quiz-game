import {enterJoinPicker} from "./entry-controls.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try {
 for(const width of [320,375,768,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto((process.env.TEST_BASE_URL??"http://127.0.0.1:3000")+"/join?hero=ot-david");await enterJoinPicker(page);
  const preview=page.locator(".join-fields .hero-preview"), roster=page.locator(".join-fields .hero-roster");
  await preview.locator("p").filter({hasText:/^David$/}).waitFor();
  async function layout(){
   await page.evaluate(()=>document.fonts.ready);
   const a=await preview.boundingBox(),b=await roster.boundingBox(),j=await page.getByRole("button",{name:"Join game",exact:true}).boundingBox();
   assert.ok(a&&b&&j,"missing picker controls");
   if(width>=820) {assert.ok(Math.abs(a.y-b.y)<=2,`Preview and roster not top aligned at ${width}: ${a.y}, ${b.y}`);assert.ok(a.x+a.width<=b.x,`Preview overlaps roster at ${width}`);}
   else assert.ok(a.y+a.height<=b.y,`Mobile preview should precede roster at ${width}`);
   assert.ok(j.y>=Math.max(a.y+a.height,b.y+b.height)-1,`Join action overlaps picker at ${width}`);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`Horizontal overflow at ${width}`);
  }
  await layout();
  await page.screenshot({path:`join-hero-after-${width}.png`,fullPage:true});
  await page.getByRole("button",{name:"Character Ruth",exact:true}).click();
  await preview.locator("p").filter({hasText:/^Ruth$/}).waitFor();
  await page.getByRole("button",{name:"Outfit color Purple",exact:true}).click();
  await preview.getByText(/Purple/).waitFor();
  await layout();
  await page.getByLabel("Join code").fill("1234567");
  await page.getByLabel("Student ID").waitFor();
  await page.getByLabel("Class PIN").waitFor();
  await layout();
  await page.screenshot({path:`join-hero-class-after-${width}.png`,fullPage:true});
  assert.deepEqual(errors,[]);console.log("Verified join layout + hero changes at",width);
  await context.close();
 }
}finally{await browser.close()}
