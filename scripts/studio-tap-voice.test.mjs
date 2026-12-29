import assert from "node:assert/strict";
import {chromium} from "playwright";
import {voices} from "../src/lib/heroVoices.ts";
import {HERO_LINES} from "../src/lib/heroLines.ts";
import {SCRIPTURE_HEROES} from "../src/lib/scriptureHeroes.ts";
const root="http://127.0.0.1:3000";
const classics=["fox","panda","dino","robot","cat","penguin","frog","astronaut","bunny","bear","bee","mouse","dragon","deer","shark","owl","lotus","comet","frost","sun"].map(id=>({id,name:id[0].toUpperCase()+id.slice(1),category:"Classic"}));
const roster=[...classics,...SCRIPTURE_HEROES];
assert.equal(roster.length,52);assert.equal(roster.filter(h=>voices[h.id]).length,41);assert.equal(roster.filter(h=>!voices[h.id]).length,11);
const stats=p=>p.evaluate(()=>({recordings:window.__studioVoice.recordings.length,speech:window.__studioVoice.speech.length}));
const model=(p,name)=>p.getByRole("button",{name:"Random move with "+name,exact:true});
const tile=(p,name)=>p.locator(".studio-grid button").filter({has:p.getByRole("img",{name,exact:true})});
const caption=p=>p.getByRole("region",{name:"Hero voice"});
async function instrument(context){
 await context.route("**/*",r=>(r.request().url().startsWith(root)&&["GET","HEAD","OPTIONS"].includes(r.request().method())||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:"))?r.continue():r.abort());
 await context.addInitScript(()=>{
   window.__studioVoice={recordings:[],speech:[],synthActive:false,cancels:0};
   const OriginalAudio=window.Audio;
   window.Audio=function(url){const audio=new OriginalAudio(url);if(String(url).includes("/audio/voices/"))audio.addEventListener("playing",()=>window.__studioVoice.recordings.push({url,audio}));return audio};
   Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:class{constructor(text){this.text=text}}});
   Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{
     getVoices:()=>[{name:"Local English",lang:"en-US",localService:true}],
     speak(u){window.__studioVoice.speech.push({text:u.text,voice:u.voice?.name});window.__studioVoice.lastUtterance=u;window.__studioVoice.synthActive=true;u.onstart?.()},
     cancel(){window.__studioVoice.cancels++;window.__studioVoice.synthActive=false},resume(){}
   }});
 });
}
const browser=await chromium.launch({args:["--no-sandbox","--disable-webgl"]});
try{
 for(const width of [396,1440]){
  const context=await browser.newContext({viewport:{width,height:width===396?672:900},reducedMotion:"reduce",hasTouch:width===396});
  await instrument(context);const page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));await page.goto(root+"/heroes");await caption(page).waitFor({state:"attached"});
  assert.equal(await caption(page).locator("button").count(),0);
  assert.deepEqual(await stats(page),{recordings:0,speech:0});
  const list=width===396?roster:roster.filter(h=>["fox","ot-miriam","ot-deborah","nt-timothy","scripture-nephi"].includes(h.id));
  for(const [i,h] of list.entries()){
   const before=await stats(page);
   await page.getByRole("button",{name:h.category,exact:true}).click();
   await tile(page,h.name).click();await model(page,h.name).waitFor();
   assert.equal(await tile(page,h.name).getAttribute("aria-pressed"),"true");
   assert.deepEqual(await stats(page),before,"Selection must not autoplay");
   assert.equal(await caption(page).locator(".hero-voice-line").count(),0);
   assert.equal(await caption(page).locator("button").count(),0);
   assert(await page.evaluate(()=>window.__studioVoice.recordings.every(r=>r.audio.paused)&&!window.__studioVoice.synthActive),"Prior hero stopped on selection");
   const hint=await model(page,h.name).getAttribute("aria-describedby");assert(hint);
   assert(await page.evaluate(id=>document.getElementById(id)?.textContent?.includes("hear voice"),hint));
   const details=page.locator(".studio-hero-details");assert.equal(await details.getAttribute("open"),null);
   const summary=details.locator("summary");
   await summary.press("Enter");assert.equal(await details.getAttribute("open"),"");
   assert(await details.getByText(HERO_LINES[h.id].kind,{exact:false}).isVisible());
   if(HERO_LINES[h.id].reference)assert(await details.getByRole("link",{name:HERO_LINES[h.id].reference,exact:true}).first().isVisible());
   await summary.press("Space");assert.equal(await details.getAttribute("open"),null);
   if(i===0&&width===396)await model(page,h.name).tap();
   else if(i===1)await model(page,h.name).press("Enter");
   else if(i===2)await model(page,h.name).press("Space");
   else await model(page,h.name).click();
   await caption(page).locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"attached"});assert.equal(await caption(page).locator(".hero-voice-line").count(),0);
   assert.equal(await caption(page).locator(".cq-voice-announcement").textContent(),voices[h.id]?.line ?? HERO_LINES[h.id].text);
   if(voices[h.id]){
    await page.waitForFunction(({n,id})=>window.__studioVoice.recordings.length===n+1&&window.__studioVoice.recordings.at(-1)?.url.endsWith("/"+id+".mp3")&&window.__studioVoice.recordings.at(-1)?.audio.currentTime>0,{n:before.recordings,id:h.id});
    assert.equal((await stats(page)).speech,before.speech);
   }else{
    await page.waitForFunction(n=>window.__studioVoice.speech.length===n+1,before.speech);
    assert.deepEqual(await page.evaluate(()=>window.__studioVoice.speech.at(-1)),{text:HERO_LINES[h.id].text,voice:"Local English"});
    assert.equal((await stats(page)).recordings,before.recordings);
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"No horizontal overflow for "+h.name);
   if(!voices[h.id]){
    await page.evaluate(()=>{window.__studioVoice.synthActive=false;window.__studioVoice.lastUtterance.onend?.()});
    await caption(page).locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"detached"});
   }
   if(i===0){
    const replay=await stats(page);await model(page,h.name).click();
    await page.waitForFunction(n=>window.__studioVoice.recordings.length===n+1,replay.recordings);
    assert(await page.evaluate(()=>window.__studioVoice.recordings.at(-2).audio.paused));
    assert.equal(await caption(page).locator(".hero-voice-line").count(),0);
   }
  }
  if(width===396)console.log("PASS all 52 Studio heroes: 41 actual existing MP3 starts and 11 simulated device fallbacks, no selection autoplay or overlap");
  await page.getByRole("button",{name:"Old Testament",exact:true}).click();await tile(page,"Miriam").click();
  const priorMute=await stats(page);await page.evaluate(()=>{localStorage.setItem("quiz-sound","off");window.dispatchEvent(new CustomEvent("quiz-audio-settings",{detail:{effects:false}}))});await model(page,"Miriam").click();
  await caption(page).locator(".cq-voice-announcement").filter({hasText:/Effects muted/}).waitFor({state:"attached"});assert.deepEqual(await stats(page),priorMute);
  await page.getByRole("button",{name:"Save to home on this device",exact:true}).click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("quiz.studio.look.v1")).characterId),"ot-miriam");
  await page.reload();await model(page,"Miriam").waitFor();assert.deepEqual(await stats(page),{recordings:0,speech:0});
  assert.equal(await caption(page).locator(".hero-voice-line").count(),0);assert.equal(await caption(page).locator("button").count(),0);
  assert.deepEqual(errors,[]);console.log("PASS Studio direct tap/keyboard, mute, selected hero, save/reload at",width);await context.close();
 }
}finally{await browser.close()}
// Actual WebGL stage and signature animation, with simulated local device TTS
// because the CI runner has no installed English speech voices.
const webgl=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 for(const width of [396,1440]){
  const context=await webgl.newContext({viewport:{width,height:width===396?672:900},reducedMotion:"no-preference"});
  await instrument(context);const page=await context.newPage();page.setDefaultTimeout(30000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(root+"/heroes");await page.getByRole("button",{name:"Old Testament",exact:true}).click();await tile(page,"Miriam").click();
  const hero=model(page,"Miriam");await hero.locator("canvas").waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector(".studio-stage .hero-model")?.getAttribute("data-renderer")==="3d");
  assert.equal(await hero.getAttribute("data-renderer"),"3d");assert.equal(await caption(page).locator("button").count(),0);
  await page.locator(".studio-stage").screenshot({path:"hero-voice-studio-miriam-idle-"+width+".png"});
  await hero.click();await caption(page).locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"attached"});assert.equal(await caption(page).locator(".hero-voice-line").count(),0);
  assert.equal(await hero.getAttribute("data-move"),"Play timbrel");
  assert.equal(await caption(page).locator(".cq-voice-announcement").textContent(),HERO_LINES["ot-miriam"].text);
  assert.deepEqual(await page.evaluate(()=>window.__studioVoice.speech.at(-1)),{text:HERO_LINES["ot-miriam"].text,voice:"Local English"});
  await page.locator(".studio-stage").screenshot({path:"hero-voice-studio-miriam-"+width+".png"});
  await page.evaluate(()=>{window.__studioVoice.synthActive=false;window.__studioVoice.lastUtterance.onend?.()});
  assert.equal(await caption(page).locator(".hero-voice-line").count(),0);
  await page.locator(".studio-hero-details > summary").click();
  await page.locator(".studio-hero-details").getByRole("link",{name:"Exodus 15:21",exact:true}).waitFor();
  await page.locator(".studio-stage").screenshot({path:"hero-voice-studio-miriam-details-"+width+".png"});
  await page.getByRole("button",{name:"Reset signature look",exact:true}).click();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  console.log("PASS actual WebGL Miriam tap/Play timbrel/fallback caption at",width);await context.close();
 }
}finally{await webgl.close()}
