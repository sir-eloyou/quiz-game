import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({args:["--no-sandbox"]});
try{
 for(const width of [320,360,390,768,1024,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await page.route("**/*",r=>["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.abort());
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("https://quiz-game-gold.vercel.app/");
  const group=page.locator('.arena .pitch [aria-label="Hero categories"]');
  await group.waitFor();await page.evaluate(()=>document.fonts.ready);
  const rects=await group.locator("button").evaluateAll(buttons=>buttons.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
  assert.equal(rects.length,4);const rows=[...new Set(rects.map(r=>Math.round(r.y)))];
  assert.equal(rows.length,width>=1180?1:2,"balanced rows at "+width);
  for(const r of rects){assert.ok(Math.abs(r.w-rects[0].w)<2,"unequal widths at "+width);assert.ok(Math.abs(r.h-rects[0].h)<2,"unequal heights at "+width);assert.ok(r.h>=44,"touch target at "+width)}
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"page overflow at "+width);
  await page.screenshot({path:`production-category-${width}.png`,fullPage:true});
  for(const [cat,hero] of [["Old Testament","Deborah"],["New Testament","Mary Magdalene"],["Book of Mormon","Nephi"],["Classic","Fox"]]){
   await group.getByRole("button",{name:cat,exact:true}).click();
   assert.equal(await group.getByRole("button",{name:cat,exact:true}).getAttribute("aria-pressed"),"true");
   await page.getByRole("button",{name:"Random move with "+hero,exact:true}).waitFor();
  }
  assert.deepEqual(errors,[]);await page.close();console.log("PASS equal category cells at",width)
 }
}finally{await browser.close()}
