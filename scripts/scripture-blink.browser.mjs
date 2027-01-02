// Run against the local production build with Playwright installed.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
try {
 for (const width of [390, 768, 1440]) {
  for (const reducedMotion of ["no-preference","reduce"]) {
   const page = await browser.newPage({viewport:{width,height:900},reducedMotion});
   await page.route("**/*", r => r.request().url().startsWith(base) ? r.continue() : r.abort());
   await page.goto(base + "/heroes");
   const tabs=page.getByRole("group",{name:"Hero categories"});
   await tabs.waitFor();
   for (const category of ["Old Testament","New Testament","Book of Mormon"]) {
    await tabs.getByRole("button",{name:category,exact:true}).click();
    const portrait=page.locator(".studio-grid svg[data-scripture-hero]").first();
    await portrait.waitFor();
    const result=await portrait.evaluate(svg=>{
     const open=svg.querySelector(".cq-scripture-eyes-open"), closed=svg.querySelector(".cq-scripture-eyes-closed");
     if(!open||!closed)return null;
     const animations=[...open.getAnimations(),...closed.getAnimations()];
     if(matchMedia("(prefers-reduced-motion: reduce)").matches)
      return {animations:animations.length,open:getComputedStyle(open).opacity,closed:getComputedStyle(closed).opacity};
     if(animations.length!==2)return {animations:animations.length};
     for(const a of animations){a.pause();const t=a.effect.getTiming();a.currentTime=Number(t.delay)+Number(t.duration)*1.92;}
     const shut={open:getComputedStyle(open).opacity,closed:getComputedStyle(closed).opacity};
     for(const a of animations){const t=a.effect.getTiming();a.currentTime=Number(t.delay)+Number(t.duration)*1.5;}
     const awake={open:getComputedStyle(open).opacity,closed:getComputedStyle(closed).opacity};
     return {animations:animations.length,shut,awake};
    });
    if(reducedMotion==="reduce")assert.deepEqual(result,{animations:0,open:"1",closed:"0"});
    else assert.deepEqual(result,{animations:2,shut:{open:"0",closed:"1"},awake:{open:"1",closed:"0"}});
   }
   await page.close();console.log("PASS",width,reducedMotion);
  }
 }
} finally { await browser.close(); }
