import {enterJoinPicker} from "./entry-controls.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const home=(process.env.TEST_BASE_URL||"http://127.0.0.1:3000"), live="https://quiz-game-gold.vercel.app";
const widths=[320,360,390,768,1024,1440],cats=["Old Testament","New Testament","Book of Mormon","Classic"];
try {
 for(const width of widths){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
   await page.route("**/*",r=>{const u=r.request().url();return (u.startsWith(home)||u.startsWith(live)||u.startsWith("data:"))&&["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.abort()});
   for(const [name,path,grid,count] of [["join","/join?hero=ot-ruth",".hero-roster",40],["studio","/heroes",".studio-grid",52]]){
    if([390,1440].includes(width)&&process.env.TILE_BASELINE==="1"){
      await page.goto(live+path);if(name==="join")await enterJoinPicker(page);
      if(name==="studio") await page.locator(grid).getByRole("button",{name:/Ruth/}).click();
      await page.locator(grid).waitFor();await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:`tile-before-${name}-${width}.png`,fullPage:true});
    }
    const errors=[];const listener=e=>errors.push(e.message);page.on("pageerror",listener);
    await page.goto(home+path);if(name==="join")await enterJoinPicker(page);
    const tabs=page.getByRole("group",{name:"Hero categories"});await tabs.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const cells=await tabs.locator("button").evaluateAll(ns=>ns.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,y:r.y}}));
    assert.equal(cells.length,4);assert.equal(new Set(cells.map(r=>Math.round(r.y))).size,((name==="join"&&width>=820)||(name==="studio"&&width>=1180))?1:2);
    for(const c of cells){assert.ok(Math.abs(c.w-cells[0].w)<1.5);assert.ok(Math.abs(c.h-cells[0].h)<1.5);assert.ok(c.h>=44)}
    let total=0;
    for(const cat of cats){
      await tabs.getByRole("button",{name:cat,exact:true}).click();
      const tiles=page.locator(grid).locator("button.hero-tile");await tiles.first().waitFor();
      const tileCount=await tiles.count();total+=tileCount;
      for(let i=0;i<tileCount;i++){
        const tile=tiles.nth(i);const nameAttr=(await tile.getAttribute("aria-label"))??await tile.innerText();
        await tile.click();
        const metrics=await tiles.evaluateAll(ns=>ns.map(n=>{let s=getComputedStyle(n),r=n.getBoundingClientRect();return {pressed:n.getAttribute("aria-pressed"),bg:s.backgroundColor,img:s.backgroundImage,clip:s.backgroundClip,border:s.borderColor,width:r.width,height:r.height,innerWidth:n.clientWidth,box:s.boxShadow,outline:s.outlineStyle}}));
        assert.equal(metrics.filter(m=>m.pressed==="true").length,1,nameAttr);
        const sel=metrics[i];assert.equal(sel.pressed,"true");assert.equal(sel.img,"none");assert.equal(sel.clip,"border-box");assert.ok(sel.width>=44&&sel.height>=44);
        const un=metrics.find(m=>m.pressed==="false");assert.ok(un.bg!==sel.bg&&un.border!==sel.border,"distinguishable "+nameAttr);
        assert.ok(metrics.every(m=>m.img==="none"&&m.clip==="border-box"));
      }
    }
    assert.equal(total,count,name+" scope at "+width);
    await tabs.getByRole("button",{name:"Old Testament",exact:true}).click(); const ruth=page.locator(grid).getByRole("button",{name:/Ruth/});await ruth.click();await page.keyboard.press("Tab");await page.keyboard.press("Shift+Tab");
    assert.equal(await ruth.evaluate(e=>getComputedStyle(e).outlineStyle),"solid");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow "+name+" "+width);
    if([390,1440].includes(width)){
     await page.getByRole("heading",{name:"Heroes",exact:true}).last().click(); // clears focus without changing selection
     await page.screenshot({path:`tile-after-${name}-${width}.png`,fullPage:true});
     await page.locator(grid).screenshot({path:`tile-after-grid-${name}-${width}.png`});
    }
    assert.deepEqual(errors,[]);page.off("pageerror",listener);
    console.log("PASS",name,width,total,"heroes selected, category grid and focus verified");
   }
   await page.close();
 }
}finally{await browser.close()}
