import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { scriptureHeroMotion } from "../src/lib/scriptureHeroMotion.ts";
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const local="http://127.0.0.1:3000",live="https://quiz-game-gold.vercel.app";
const trio=[["ot-david","David","Old Testament"],["ot-ruth","Ruth","Old Testament"],["scripture-nephi","Nephi","Book of Mormon"],["nt-peter","Peter","New Testament"],["ot-miriam","Miriam","Old Testament"],["scripture-lehi","Lehi","Book of Mormon"]];
try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"no-preference"});
  await context.route("**/*",r=>(r.request().url().startsWith(local)||r.request().url().startsWith(live)||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:"))&&["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.abort());
  for(const [id,name,category] of trio){
   for(const [phase,root] of [["before",live],["after",local]]){
    const page=await context.newPage();page.setDefaultTimeout(25000);let errs=[];page.on("pageerror",e=>errs.push(e.message));
    await page.goto(root+"/heroes");
    await page.getByRole("button",{name:category,exact:true}).click();
    await page.locator(".studio-grid button").filter({has:page.getByRole("img",{name,exact:true})}).click();
    const target=page.getByRole("button",{name:"Random move with "+name,exact:true});
    await target.locator("canvas").waitFor({state:"visible"});
    if(phase==="after")await page.locator('.hero-model[data-renderer="3d"]').waitFor();
    else await target.locator("svg").waitFor({state:"hidden"});
    await page.waitForTimeout(400);
    await page.locator(".studio-stage").screenshot({path:`motion-${phase}-${id}-${width}-idle.png`});
    if(phase==="after"){
      const signature=scriptureHeroMotion(id)[0];
      await target.click();
      assert.equal(await target.getAttribute("data-move"),signature);
      await page.waitForTimeout(350);
      const a=await target.screenshot({path:`motion-${phase}-${id}-${width}-act1.png`});
      await page.waitForTimeout(350);
      const b=await target.screenshot({path:`motion-${phase}-${id}-${width}-act2.png`});
      assert.notEqual(createHash("sha256").update(a).digest("hex"),createHash("sha256").update(b).digest("hex"),"real frame change "+name);
      await page.waitForFunction(()=>document.querySelector(".hero-model")?.getAttribute("data-move")==="Idle",null,{timeout:10000});
      assert.equal(await target.getAttribute("data-renderer"),"3d");
    }
    assert.deepEqual(errs,[]);
    console.log("ACTUAL WEBGL",phase,id,width);
    await page.close()
   }
  }
  await context.close();
 }
}finally{await browser.close()}
