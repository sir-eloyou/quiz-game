import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
const baseline=process.env.MODE==="before",label=baseline?"before":"after",root="http://127.0.0.1:3000",out="race-camera-preview";
const soloPick=baseline?async(page,correct,round)=>page.getByRole("button",{name:round===1?"Mercury":"5",exact:true}).click():(await import("./scripture-demo-helpers.mjs")).soloPick;
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const errors=[];
async function safeContext(width,height,record=false,reduced="no-preference"){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:reduced,...(record?{recordVideo:{dir:out,size:{width,height}}}:{})});
 await context.route("**/*",r=>r.request().url().startsWith(root)||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
 await context.addInitScript(()=>localStorage.setItem("quiz.studio.look.v1",JSON.stringify({characterId:"scripture-nephi",color:"blue",item:"none"})));
 return context;
}
async function newPage(context){const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));return page}
async function fitting(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow")}
async function actualHero(page,track){const hero=track.locator(".runner .race-hero").first();await hero.waitFor();await hero.scrollIntoViewIfNeeded();await hero.locator("canvas[data-ready]").waitFor({timeout:20000});const pixels=await hero.locator("canvas").evaluate(c=>{const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;return {corners:[d[3],d[(c.width-1)*4+3],d[(c.height-1)*c.width*4+3],d[d.length-1]],drawn:d.some((x,i)=>i%4===3&&x>150)}});assert.deepEqual(pixels.corners,[0,0,0,0]);assert(pixels.drawn);}
async function dismissCeremony(page){
 const dialog=page.getByRole("dialog",{name:/Before this round|Ranks are changing|Updated standings/});
 await dialog.waitFor({timeout:13000});
 const skip=dialog.getByRole("button",{name:"Skip animation"});
 if(await skip.isVisible())await skip.click();
 await dialog.getByRole("button",{name:"Return to results"}).click();
 await dialog.waitFor({state:"hidden",timeout:10000});
}
async function closeRecord(context,page,name){const video=page.video();await context.close();if(video){const f=await video.path();await fs.rename(f,path.join(out,`${label}-${name}.webm`));}}
try{
 // Actual browser practice flow, same saved hero and question on both versions.
 for(const width of [320,390,768,1280,1440]){
  const record=width===1280;
  const context=await safeContext(width,900,record,width===320?"reduce":"no-preference"),page=await newPage(context);
  await page.goto(root+"/demo/local-play");
  await page.getByRole("button",{name:/^Racing Mode/}).first().click();
  await page.getByRole("button",{name:"Start Racing Mode",exact:true}).click();
  const track=page.locator(".local-race-road");
  await actualHero(page,track);await fitting(page);
  await soloPick(page,true,1);
  if(!baseline){
   await page.waitForFunction(()=>Number(document.querySelector(".local-race-road")?.getAttribute("data-position"))===.5&&Number(document.querySelector(".local-race-road")?.getAttribute("data-camera"))>0);
   const camera=Number(await track.getAttribute("data-camera"));assert(camera>0);
   if(width===320)assert.equal(await track.locator(".race-world").evaluate(e=>getComputedStyle(e).transitionDuration),"0s");
   else assert.notEqual(await track.locator(".race-world").evaluate(e=>getComputedStyle(e).transitionDuration),"0s");
   await page.waitForTimeout(1800);
   await page.getByRole("button",{name:"Overview",exact:true}).click();assert.equal(await track.getAttribute("data-camera"),"0.0000");assert.equal(await track.getAttribute("data-view"),"overview");
   await page.getByRole("button",{name:"Follow track",exact:true}).click();assert(Number(await track.getAttribute("data-camera"))>0);await page.waitForTimeout(1800);
  }else await page.waitForTimeout(1800);
  await track.scrollIntoViewIfNeeded();await actualHero(page,track);await fitting(page);
  await page.screenshot({path:`${out}/${label}-local-${width}.png`,fullPage:false});
  if(record){
   await page.getByRole("button",{name:/^Next question/}).click();
   await soloPick(page,true,2);
   if(!baseline){
    await page.waitForFunction(()=>document.querySelector(".local-race-road")?.getAttribute("data-crossed")==="true");
    await page.waitForTimeout(1750);
    const cross=await track.evaluate(e=>{const h=e.querySelector(".runner").getBoundingClientRect(),f=e.querySelector(".race-finish-mark").getBoundingClientRect(),road=e.getBoundingClientRect();return {past:h.x+h.width/2>f.x+f.width/2,visible:h.right<=road.right&&h.left>=road.left}});
    assert(cross.past&&cross.visible,"actual final runner crossed visible flag");
    await page.getByText("Finish reached",{exact:true}).waitFor();
   }else await page.waitForTimeout(1900);
   await track.scrollIntoViewIfNeeded();
   await page.screenshot({path:`${out}/${label}-local-finish.png`,fullPage:false});
  }
  await closeRecord(context,page,`local-${width}`);
 }
 // Actual 30-player classroom rehearsal, no real room or student rows.
 const context=await safeContext(1280,900,true),page=await newPage(context);
 await page.goto(root+"/demo?mode=racing");
 await page.getByText(/30\s+ready/).waitFor();
 await page.getByRole("button",{name:"Start game →"}).click();
 let track=page.getByRole("region",{name:"Race track",exact:true});
 await track.waitFor({timeout:20000});
 await actualHero(page,track);
 // Wait until real synthetic submissions arrive. No fabricated score injection.
 await page.waitForFunction(()=>[...document.querySelectorAll(".driver em")].filter(e=>e.textContent.includes("In")).length>=3,null,{timeout:16000});
 await page.getByRole("button",{name:/Reveal answers/}).click();
 await page.getByRole("heading",{name:"Race track",exact:true}).waitFor({timeout:16000});
 track=page.getByRole("region",{name:"Race track",exact:true});
 await track.scrollIntoViewIfNeeded();
 if(!baseline){
   await page.waitForFunction(()=>[...document.querySelectorAll(".race-window")].some(el=>Number(el.getAttribute("data-camera"))>0));
   await page.waitForTimeout(1900);
   assert.equal(await page.locator("dialog.rank-ceremony").count(),0,"racing uses its actual ranked track, not a duplicate modal");
   const rows=track.locator(".lane");assert(await track.evaluate(e=>e.getBoundingClientRect().width>innerWidth*.7),"actual racing leaderboard fills the projector view");
   assert.equal(await rows.count(),5);
   assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(e=>Number(e.getAttribute("data-rank")))),[1,2,3,4,5]);
   const cameras=await track.locator(".race-window").evaluateAll(nodes=>nodes.map(e=>e.getAttribute("data-camera")));assert.equal(new Set(cameras).size,1);
   await page.screenshot({path:`${out}/${label}-classroom-follow.png`,fullPage:false});
   const follow=track.getByLabel("Follow racer",{exact:true});assert.equal(await follow.locator("option").count(),30);await follow.selectOption({index:14});
   await track.getByText("Ranks 11–15 of 30",{exact:true}).waitFor();
   assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(e=>Number(e.getAttribute("data-rank")))),[11,12,13,14,15]);
   await track.getByRole("button",{name:"Overview",exact:true}).click();
   assert.equal(await track.locator('.race-window[data-view="overview"][data-camera="0.0000"]').count(),5);
   await page.screenshot({path:`${out}/${label}-classroom-overview.png`,fullPage:false});
   await follow.selectOption({index:0});
   await track.getByRole("button",{name:"Follow track",exact:true}).click();
   await track.getByText("Ranks 1–5 of 30",{exact:true}).waitFor();
   await page.waitForTimeout(1800);
 }else {await dismissCeremony(page);await page.waitForTimeout(1800);}
 await fitting(page);
 await page.screenshot({path:`${out}/${label}-classroom-1280.png`,fullPage:false});
 // Traverse all five real rehearsal laps; the final normalized score state drives the finish.
 for(let round=1;round<5;round++){
  if(!baseline)await page.getByRole("button",{name:"Return to results",exact:true}).click();
  await page.getByRole("button",{name:/^Next question/}).click();
  await page.getByRole("heading",{name:"Live grid",exact:true}).waitFor({timeout:20000});
  await page.waitForFunction(()=>[...document.querySelectorAll(".driver em")].filter(e=>e.textContent.includes("In")).length>=3,null,{timeout:16000});
  await page.getByRole("button",{name:/Reveal answers/}).click();
  await page.getByRole("heading",{name:round===4?"Finish line":"Race track",exact:true}).waitFor({timeout:20000});
  if(baseline)await dismissCeremony(page);else {await page.waitForTimeout(1900);assert.equal(await page.locator("dialog.rank-ceremony").count(),0)}
 }
 if(!baseline){
  // The followed racer remains selected across rank changes. The original leader
  // may not be the eventual winner, so explicitly select the final actual leader.
  await track.getByLabel("Follow racer",{exact:true}).selectOption({index:0});
  await track.getByText("Ranks 1–5 of 30",{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.lane[data-rank="1"] .race-window')?.getAttribute("data-crossed")==="true");
  await page.waitForTimeout(1750);
  const crossed=await track.locator('.lane:has(.race-window[data-crossed="true"])').evaluateAll(rows=>rows.map(row=>({rank:Number(row.getAttribute("data-rank")),score:row.querySelector(".driver b:last-child")?.textContent})));
  assert(crossed.length>=1&&crossed[0].rank===1&&crossed.every(r=>r.score===crossed[0].score));
  const flag=await track.locator('.lane[data-rank="1"] .race-window').evaluate(e=>{const road=e.getBoundingClientRect(),f=e.querySelector(".race-finish-mark").getBoundingClientRect(),h=e.querySelector(".runner").getBoundingClientRect();return f.left>=road.left&&f.right<=road.right&&h.x+h.width/2>f.x+f.width/2&&h.right<=road.right});
  assert(flag,"leader actually crosses the visible finish flag");
 }else await page.waitForTimeout(1800);
 await track.scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/${label}-classroom-finish.png`,fullPage:false});
 await closeRecord(context,page,"classroom-1280");
 assert.deepEqual(errors,[]);
 console.log(label,"actual transparent 3D race practice at five widths, 30-player classroom demo, responsive and video.");
}finally{await browser.close()}
