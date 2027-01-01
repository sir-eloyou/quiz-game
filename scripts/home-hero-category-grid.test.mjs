// Homepage category controls were intentionally removed. Exercise every existing
// hero exactly once per shuffled bag, plus real recordings and device fallback.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {existsSync,statSync} from "node:fs";
import {voices} from "../src/lib/heroVoices.ts";
import {HERO_LINES} from "../src/lib/heroLines.ts";
import {SCRIPTURE_HEROES} from "../src/lib/scriptureHeroes.ts";
const root=process.env.TEST_BASE_URL??"http://127.0.0.1:3000";
const classic=["fox","panda","dino","robot","cat","penguin","frog","astronaut","bunny","bear","bee","mouse","dragon","deer","shark","owl","lotus","comet","frost","sun"];
const roster=[...classic,...SCRIPTURE_HEROES.map(h=>h.id)],free=new Set([...classic.slice(0,8),...SCRIPTURE_HEROES.map(h=>h.id)]);
const recordings=roster.filter(id=>voices[id]);
const fallbacks=roster.filter(id=>!voices[id]);
assert.equal(roster.length,52);assert.equal(recordings.length,41);assert.equal(fallbacks.length,11);
for(const id of recordings){const path="public/audio/voices/"+id+".mp3";assert(existsSync(path));assert(statSync(path).size>0)}
for(const id of fallbacks)assert(HERO_LINES[id]?.text);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const getId=page=>page.locator("[data-home-hero]").getAttribute("data-home-hero");
const next=page=>page.getByRole("button",{name:"Next hero",exact:true});
const prev=page=>page.getByRole("button",{name:"Previous hero",exact:true});
const hero=page=>page.locator(".arena .hero-model");
const stats=page=>page.evaluate(()=>({recordings:window.__homeVoice.recordings.length,speech:window.__homeVoice.speech.length}));
const sequences=[];
try{
 for(const width of [320,390,689,768,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:width===689?541:900},reducedMotion:"reduce",hasTouch:width===390});
  await context.route("**/*",r=>r.request().url().startsWith(root)||r.request().url().startsWith("data:")||r.request().url().startsWith("blob:")?r.continue():r.abort());
  await context.addInitScript(()=>{
   window.__homeVoice={recordings:[],speech:[],synthActive:false,cancels:0};
   const RealAudio=window.Audio;
   window.Audio=function(url){
    const audio=new RealAudio(url);
    if(String(url).includes("/audio/voices/"))audio.addEventListener("playing",()=>window.__homeVoice.recordings.push({url,audio}));
    return audio;
   };
   Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:class{constructor(text){this.text=text}}});
   Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{
    getVoices:()=>[{name:"Local English",lang:"en-US",localService:true}],
    speak(u){window.__homeVoice.speech.push({text:u.text,voice:u.voice?.name});window.__homeVoice.synthActive=true;u.onstart?.()},
    cancel(){window.__homeVoice.cancels++;window.__homeVoice.synthActive=false},resume(){}
   }});
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(root);await hero(page).waitFor();await page.evaluate(()=>document.fonts.ready);
  const panel=page.getByRole("region",{name:"Hero voice"});
  assert.equal(await page.locator('.arena [aria-label="Hero categories"]').count(),0);
  assert.equal(await panel.locator("button").count(),0);
  assert.equal(await panel.locator(".hero-voice-line").count(),0);
  assert.deepEqual(await stats(page),{recordings:0,speech:0},"No autoplay");
  assert(await prev(page).isDisabled());
  const actions=page.locator(".arena .actions");
  assert.equal(await actions.getByRole("link",{name:/Join Game/}).count(),1);
  assert.equal(await actions.getByRole("link",{name:/Create \/ Host/}).count(),1);
  assert.equal(await page.locator(".arena a[href^=\u0022/demo\u0022],.arena a[href^=\u0022/design-preview\u0022]").count(),0);
  assert.equal(await page.getByRole("navigation",{name:"Explore",exact:true}).getByRole("link",{name:"Demos",exact:true}).getAttribute("href"),"/demos");
  assert.equal(await page.getByRole("navigation",{name:"Explore",exact:true}).getByRole("link",{name:"Hero Studio",exact:true}).getAttribute("href"),"/heroes");
  const initial=await getId(page);
  const seen=new Set([initial]);
  const order=[initial];
  const count=width===390?52:5;
  for(let i=0;i<count;i++){
   const id=await getId(page);
   const before=await stats(page);
   assert.equal(await hero(page).count(),1);
   assert.match(await hero(page).getAttribute("aria-label"),/^Hear .+ and see a random move$/);
   if(width===390&&i===0)await hero(page).tap(); // native touch
   else if(i===1){await hero(page).focus();await page.keyboard.press("Enter");}
   else if(i===2){await hero(page).focus();await page.keyboard.press("Space");}
   else await hero(page).click();
   await panel.locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"attached"});assert.equal(await panel.locator(".hero-voice-line").count(),0);
   assert.equal(await panel.locator(".cq-voice-announcement").textContent(),voices[id]?.line??HERO_LINES[id].text,"Caption matches the exact played recording greeting or sourced fallback");
   if(voices[id]){
    await page.waitForFunction(({n,id})=>window.__homeVoice.recordings.length===n+1&&window.__homeVoice.recordings.at(-1)?.url.endsWith("/"+id+".mp3")&&window.__homeVoice.recordings.at(-1)?.audio.currentTime>0,{n:before.recordings,id});
    assert.equal((await stats(page)).speech,before.speech);
   }else{
    await page.waitForFunction(n=>window.__homeVoice.speech.length===n+1,before.speech);
    assert.deepEqual(await page.evaluate(()=>window.__homeVoice.speech.at(-1)),{text:HERO_LINES[id].text,voice:"Local English"});
    assert.equal((await stats(page)).recordings,before.recordings);
   }
   assert.equal(await panel.locator("button").count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Horizontal overflow at "+width+" / "+id);
   const rect=await hero(page).boundingBox();assert(rect&&rect.width>=44&&rect.height>=44);
   if(i===0&&[390,689,1440].includes(width)){await page.locator(".arena").screenshot({path:"home-category-removed-voice-"+width+".png"});}
   // Repeated clicks stop previous playback (both MP3 and simulated local speech),
   // then replay the same hero rather than starting another voice concurrently.
   if(i===0){
    const prevStats=await stats(page);await hero(page).click();
    if(voices[id]){await page.waitForFunction(n=>window.__homeVoice.recordings.length===n+1,prevStats.recordings);assert(await page.evaluate(()=>window.__homeVoice.recordings.at(-2).audio.paused))}
    else{await page.waitForFunction(n=>window.__homeVoice.speech.length===n+1,prevStats.speech);assert(await page.evaluate(()=>window.__homeVoice.cancels>0))}
   }
   const beforeNext=await stats(page);
   await next(page).click();
   const newId=await getId(page);assert.notEqual(newId,id,"Immediate repeat");
   assert.deepEqual(await stats(page),beforeNext,"Next is silent");
   assert(await page.evaluate(()=>window.__homeVoice.recordings.every(r=>r.audio.paused)&&!window.__homeVoice.synthActive),"Previous voice stopped on navigation");
   assert.equal(await panel.locator(".hero-voice-line").count(),0);
   if(i<count-1){assert(!seen.has(newId),"Repeated before bag exhausted");seen.add(newId);order.push(newId)}
   const href=await actions.getByRole("link",{name:/Join Game/}).getAttribute("href");assert.equal(href,free.has(newId)?"/join?hero="+newId:"/join");
   if(i===0&&[390,689,1440].includes(width))await page.locator(".arena").screenshot({path:"home-category-removed-"+width+".png"});
  }
  if(width===390){assert.deepEqual([...seen].sort(),[...roster].sort());console.log("PASS every hero: 41 actual MP3 voice paths, 11 simulated device fallback paths, no repeat until all 52 shown")}
  await prev(page).click();assert.notEqual(await getId(page),null);assert.equal(await panel.locator(".hero-voice-line").count(),0);
  await page.evaluate(()=>{localStorage.setItem("quiz-sound","off");window.dispatchEvent(new CustomEvent("quiz-audio-settings",{detail:{effects:false}}))});
  const beforeMute=await stats(page);await hero(page).click();await panel.getByText(/Effects muted/).waitFor();assert.deepEqual(await stats(page),beforeMute);
  assert.deepEqual(errors,[]);sequences.push(order.slice(0,5).join(","));
  await context.close();console.log("PASS homepage no category/sound controls, tap, keyboard, mute, silent Next, previous history at",width);
 }
 assert(new Set(sequences).size>1,"Independent visits produce different shuffled orders");
 // Actual browser device service availability varies; no mocked engine here.
 const real=await browser.newPage({viewport:{width:390,height:844}});
 await real.addInitScript(()=>{localStorage.setItem("quiz.studio.look.v1",JSON.stringify({characterId:"ot-ruth",color:"blue",item:"none"}));window.__realRuth={spoken:[],captions:[]};if(window.SpeechSynthesis?.prototype.speak){const original=window.SpeechSynthesis.prototype.speak;window.SpeechSynthesis.prototype.speak=function(utterance){window.__realRuth.spoken.push(utterance.text);return original.call(this,utterance)}}new MutationObserver(()=>{const caption=document.querySelector(".cq-voice-announcement")?.textContent;if(caption&&!window.__realRuth.captions.includes(caption))window.__realRuth.captions.push(caption)}).observe(document,{childList:true,subtree:true,characterData:true});});
 await real.goto(root);await real.getByRole("button",{name:"Hear Ruth and see a random move",exact:true}).click();
 const ruthLine=HERO_LINES["ot-ruth"].text;
 await real.waitForFunction(line=>window.__realRuth.spoken.includes(line)||window.__realRuth.captions.includes("Voice unavailable"),ruthLine);
 const realVoice=await real.evaluate(()=>window.__realRuth);if(realVoice.spoken.length)assert.deepEqual(realVoice.spoken,[ruthLine]);else assert(realVoice.captions.includes("Voice unavailable"),"Real engine unavailable is disclosed");
 assert.equal(await real.getByRole("region",{name:"Hero voice"}).locator("button").count(),0);
 console.log("Actual headless browser local English voices:",await real.evaluate(()=>window.speechSynthesis?.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith("en")).length??0));
 await real.locator(".arena").screenshot({path:"home-category-removed-fallback-390.png"});
 await real.close();
}finally{await browser.close()}
