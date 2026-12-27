import {chromium} from "playwright";
import assert from "node:assert/strict";
import {SCRIPTURE_HEROES} from "../src/lib/scriptureHeroes.ts";
const female=SCRIPTURE_HEROES.filter(h=>h.gender==="female");
assert.equal(female.length,13);
const local="http://127.0.0.1:3000",live="https://quiz-game-gold.vercel.app";
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 for(const width of [390,1440]){
  const group=width===1440?female:female.filter(h=>["ot-ruth","scripture-sariah","nt-mary-magdalene"].includes(h.id));
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  await context.route("**/*",r=>(r.request().url().startsWith(local)||r.request().url().startsWith(live)||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:"))&&["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.abort());
  for(const h of group)for(const [phase,root] of [["before",live],["after",local]]){
    const page=await context.newPage();page.setDefaultTimeout(25000);const errs=[];page.on("pageerror",e=>errs.push(e.message));
    await page.goto(root+"/heroes");await page.getByRole("button",{name:h.category,exact:true}).click();await page.locator(".studio-grid button").filter({has:page.getByRole("img",{name:h.name,exact:true})}).click();
    const target=page.getByRole("button",{name:"Random move with "+h.name,exact:true});
    await target.locator("canvas").waitFor({state:"visible"});
    if(phase==="after")await page.locator('.hero-model[data-renderer="3d"]').waitFor();else await target.locator("svg").waitFor({state:"hidden"});
    await page.waitForTimeout(250);
    await target.screenshot({path:`female-${phase}-${h.id}-${width}-full.png`});
    await page.getByRole("button",{name:"Face",exact:true}).click();await page.waitForTimeout(350);
    await target.screenshot({path:`female-${phase}-${h.id}-${width}-face.png`});
    assert.deepEqual(errs,[]);console.log("PASS actual 3D female render",phase,h.name,width);await page.close();
  }
  await context.close()
 }
}finally{await browser.close()}
