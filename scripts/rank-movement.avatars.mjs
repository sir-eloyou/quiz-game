import {clickHostSecondary} from "./host-control-helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
await fs.mkdir("rank-audit",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const base="http://127.0.0.1:3000";
try{
 for(const width of [375,768,1440]){
  for(const mode of ["classic","boss","tug","racing"]){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
   await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
   const page=await ctx.newPage();page.setDefaultTimeout(22000);
   await page.goto(base+"/demo?mode="+mode);
   await page.getByRole("heading",{name:"Rehearse a live game"}).waitFor();
   if(mode!=="racing")await clickHostSecondary(page,"Automatic round focus on");else assert.equal(await page.getByRole("button",{name:"Automatic round focus on"}).count(),0,"Racing uses the actual track leaderboard");await page.getByRole("button",{name:/Start game/}).click();
   if(mode!=="racing"){await page.getByRole("button",{name:/Reveal answers/}).click();}
   const hero=page.locator("button.race-hero").first();await hero.waitFor();
   await hero.scrollIntoViewIfNeeded();
   await page.waitForTimeout(1000);
   const styles=await hero.evaluate(el=>{
    const s=getComputedStyle(el),canvas=el.querySelector("canvas"),c=canvas?.getContext("2d");
    const alpha=canvas?.dataset.ready&&c?c.getImageData(0,0,1,1).data[3]:null;
    return {background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow,padding:s.padding,alpha,keyboard:el.tabIndex>=0};
   });
   assert.equal(styles.background,"rgba(0, 0, 0, 0)",mode+" background "+width);
   assert.equal(styles.border,"0px");assert.equal(styles.shadow,"none");
   assert.equal(styles.padding,"0px");assert.ok(styles.keyboard);
   if(styles.alpha!==null)assert.equal(styles.alpha,0,"transparent rendered corner");
   await page.screenshot({path:"rank-audit/"+width+"-"+mode+"-transparent-avatar.png",fullPage:true});
   console.log("AVATAR",width,mode,JSON.stringify(styles));
   await ctx.close();
  }
 }
}finally{await browser.close();}
