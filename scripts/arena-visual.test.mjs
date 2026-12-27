import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
const out="arena-visual";
await mkdir(out,{recursive:true});
const urls=[["before",process.env.BASELINE_URL??"https://quiz-game-gold.vercel.app"],["after","http://127.0.0.1:3000"]];
const browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
async function check(page,selector,after){
 const avatars=page.locator(selector);
 await avatars.first().waitFor({timeout:12000});
 if(!after)return;
 const measurements=await avatars.evaluateAll(elements=>elements.map(e=>{
   const style=getComputedStyle(e),b=e.getBoundingClientRect(),road=e.closest(".road")?.getBoundingClientRect();
   return {background:style.backgroundColor,border:style.borderTopWidth,shadow:style.boxShadow,within:!road||b.top>=road.top-0.5&&b.bottom<=road.bottom+0.5&&b.left>=road.left-0.5&&b.right<=road.right+0.5};
 }));
 for (const m of measurements){assert.equal(m.background,"rgba(0, 0, 0, 0)");assert.equal(m.border,"0px");assert.equal(m.shadow,"none");assert.ok(m.within)}
 await avatars.first().scrollIntoViewIfNeeded();
 // Real shared 3D atlas on supported (software-WebGL) browser, not a mock.
 await avatars.first().locator("canvas[data-ready]").waitFor({timeout:18000});
 const pixels=await avatars.first().locator("canvas").evaluate(c=>{
   const ctx=c.getContext("2d"),d=ctx.getImageData(0,0,c.width,c.height).data;
   return {corners:[d[3],d[(c.width-1)*4+3],d[(c.height-1)*c.width*4+3],d[d.length-1]],drawn:d.some((x,i)=>i%4===3&&x>150)};
 });
 assert.deepEqual(pixels.corners,[0,0,0,0]);assert.ok(pixels.drawn);
}
try{
 for(const [label,base] of urls)for(const width of [320,360,390,768,1440]){
  const after=label==="after";
  for(const mode of ["racing","tug"]){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
   await page.addInitScript(()=>localStorage.setItem("quiz.studio.look.v1",JSON.stringify({characterId:"panda",color:"pink",item:"none"})));
   await page.goto(base+"/demo/local-play");
   const human=mode==="racing"?"Racing Mode":"Tug of War";
   await page.getByRole("button",{name:new RegExp("^"+human+"\\b")}).first().click();
   await page.getByRole("button",{name:"Start "+human,exact:true}).click();
   if(mode==="racing"){await page.getByRole("button",{name:"Random move with Panda",exact:true}).waitFor(); await check(page,".race-hero",after);}
   else if(after){await check(page,".pull-side .race-hero",true);}
   await page.screenshot({path:out+"/"+label+"-local-"+mode+"-"+width+".png",fullPage:true});
   if(after)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.close();
   const room=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
   await room.goto(base+"/demo?mode="+mode);
   if(mode==="tug"){await room.getByText("Pull for your team").waitFor();if(after)await check(room,".pull-side .race-hero",true);await room.screenshot({path:out+"/"+label+"-demo-tug-lobby-"+width+".png",fullPage:false});}
   await room.getByRole("button",{name:"Start game →"}).click();
   if(mode==="racing"){await room.getByRole("region",{name:"Race track"}).waitFor();await check(room,".runner .race-hero",after);}
   else if(after){await room.locator(".rope-stage").waitFor();await check(room,".pull-side .race-hero",true);}
   await room.screenshot({path:out+"/"+label+"-demo-"+mode+"-"+width+".png",fullPage:false});
   if(after)assert.ok(await room.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await room.close();
  }
 }
}finally{await browser.close()}
console.log("Responsive transparent arena renders verified");
