import {enterJoinPicker} from "./entry-controls.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import {voices} from "../src/lib/heroVoices.ts";
import { HERO_LINES } from "../src/lib/heroLines.ts";
import { SCRIPTURE_HEROES } from "../src/lib/scriptureHeroes.ts";
const roster=new Set([...SCRIPTURE_HEROES.map(h=>h.id),"fox","panda","dino","robot","cat","penguin","frog","astronaut","bunny","bear","bee","mouse","dragon","deer","shark","owl","lotus","comet","frost","sun"]);assert.equal(roster.size,52);assert.deepEqual(Object.keys(HERO_LINES).sort(),[...roster].sort());
assert.equal(new Set(Object.values(HERO_LINES).map(l=>l.text)).size,52);
for(const h of SCRIPTURE_HEROES){const line=HERO_LINES[h.id];assert.ok(line.reference&&line.source?.startsWith("https://")&&line.kind!=="Original hero encouragement");assert.ok(line.text.split(/\s+/).length<=18);}
for(const [id,line] of Object.entries(HERO_LINES)){if(!SCRIPTURE_HEROES.some(h=>h.id===id))assert.equal(line.kind,"Original hero encouragement")}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const root=(process.env.TEST_BASE_URL||"http://127.0.0.1:3000");
try{
for(const width of [320,390,768,1440]){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
 await context.route("**/*",r=>r.request().url().startsWith(root)&&["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.abort());
 // Exercise the device speech fallback on every viewport, including file failures.
 await context.route("**/audio/voices/*.mp3",r=>r.abort());
 await context.addInitScript(()=>{
  window.__speech={calls:[],cancels:0,local:true};
  Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:class{constructor(text){this.text=text}}});
  Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{
   getVoices:()=>[{name:"Remote English",lang:"en-US",localService:false},...(window.__speech.local?[{name:"Local English",lang:"en-US",localService:true}]:[])],
   speak(u){window.__speech.calls.push({text:u.text,voice:u.voice?.name??"browser-default",local:u.voice?.localService??null});},
   cancel(){window.__speech.cancels++}
  }})
 });
 const page=await context.newPage();const errs=[];page.on("pageerror",e=>errs.push(e.message));
 await page.goto(root+"/heroes");const panel=page.getByRole("region",{name:"Hero voice"});await panel.waitFor({state:"attached"});
 assert.equal(await page.evaluate(()=>window.__speech.calls.length),0,"no autoplay");assert.equal(await page.locator('.hero-voice-panel').count(),0);assert.equal(await panel.locator('.cq-voice-announcement').textContent(),'');assert.equal(await panel.locator('button').count(),0);
 await page.getByRole("button",{name:"Book of Mormon",exact:true}).click();
 const tile=page.locator(".studio-grid button").filter({has:page.getByRole("img",{name:"Nephi",exact:true})});await tile.click();
 const model=page.getByRole("button",{name:"Random move with Nephi",exact:true});
 await model.click();await panel.locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"attached"});assert.equal(await panel.locator(".hero-voice-line").count(),0);
 assert.equal(await panel.locator(".cq-voice-announcement").textContent(),voices["scripture-nephi"]?.line ?? HERO_LINES["scripture-nephi"].text);
 await page.waitForFunction(()=>window.__speech.calls.length>0);
 assert.deepEqual(await page.evaluate(()=>window.__speech.calls[0]),{text:voices["scripture-nephi"]?.line ?? HERO_LINES["scripture-nephi"].text,voice:"Local English",local:true});
 await model.press("Enter");await page.waitForFunction(()=>window.__speech.calls.length===2);assert.ok(await page.evaluate(()=>window.__speech.cancels)>=1);
 await page.evaluate(()=>{localStorage.setItem("quiz-sound","off");window.dispatchEvent(new CustomEvent("quiz-audio-settings",{detail:{effects:false}}))});
 await model.click();assert.equal(await page.evaluate(()=>window.__speech.calls.length),2);assert.match(await panel.locator(".cq-voice-announcement").textContent(),/Effects muted/);
 await page.evaluate(()=>{localStorage.setItem("quiz-sound","on");window.dispatchEvent(new CustomEvent("quiz-audio-settings",{detail:{effects:true}}));window.__speech.local=false});
 await page.getByRole("button",{name:"New Testament",exact:true}).click();await page.locator(".studio-grid button").filter({has:page.getByRole("img",{name:"Mary Magdalene",exact:true})}).click();
 await page.getByRole("button",{name:"Random move with Mary Magdalene",exact:true}).click();await panel.locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"attached"});assert.equal(await panel.locator(".hero-voice-line").count(),0);
 await page.waitForFunction(()=>window.__speech.calls.length===3);
 await page.locator(".studio-hero-details > summary").click();assert.ok(await page.locator(".studio-hero-details").getByText(/Inspired reflection/).isVisible());assert.equal(await panel.locator("q").count(),0);assert.deepEqual(await page.evaluate(()=>window.__speech.calls.at(-1)),{text:voices["nt-mary-magdalene"]?.line ?? HERO_LINES["nt-mary-magdalene"].text,voice:"browser-default",local:null});assert.equal(await page.evaluate(()=>window.__speech.calls.length),3);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(width===390||width===1440)await page.locator(".studio-stage").screenshot({path:`hero-voice-reflection-${width}.png`});
 await page.evaluate(()=>window.__speech.local=true);
 await page.getByRole("button",{name:"Book of Mormon",exact:true}).click();await tile.click();await model.click();await panel.locator(".cq-voice-announcement").filter({hasText:/\S/}).waitFor({state:"attached"});assert.equal(await panel.locator(".hero-voice-line").count(),0);
 if(width===390||width===1440)await page.locator(".studio-stage").screenshot({path:`hero-voice-scripture-${width}.png`});
 await page.getByRole("button",{name:"Old Testament",exact:true}).click();await page.locator(".studio-grid button").filter({has:page.getByRole("img",{name:"Ruth",exact:true})}).click();
 assert.ok(await page.evaluate(()=>window.__speech.cancels)>=2);assert.equal(await panel.locator(".hero-voice-line").count(),0);
 await page.goto(root+"/join?hero=ot-ruth");await enterJoinPicker(page);await page.getByRole("button",{name:"Hear hero message"}).click();await page.waitForFunction(()=>window.__speech.calls.length>0);assert.equal(await page.locator(".hero-voice-line").count(),0);
 assert.equal(await page.evaluate(()=>window.__speech.calls.length),1);
 await page.evaluate(()=>localStorage.setItem("quiz.studio.look.v1",JSON.stringify({characterId:"fox",color:"orange",item:"none"})));
 await page.goto(root);const homePanel=page.getByRole("region",{name:"Hero voice"});const homeHero=page.getByRole("button",{name:"Hear Fox and see a random move",exact:true});await homeHero.waitFor();assert.equal(await homePanel.locator("button").count(),0);await homeHero.click();await page.waitForFunction(()=>window.__speech.calls.length>0);assert.equal(await page.evaluate(()=>window.__speech.calls[0].text),voices.fox.line);assert.equal(await homePanel.locator(".cq-voice-announcement").textContent(),voices.fox.line);
 assert.equal(await homePanel.locator(".hero-voice-line").count(),0);assert.equal(await homePanel.locator("a").count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.deepEqual(errs,[]);await context.close();console.log("PASS caption, local-preferred/default browser speech, global mute, selection cleanup, replay and Classic at",width)
}
 // Verify the recording path separately without mocking the audio element.
 const recorded=await browser.newPage({viewport:{width:390,height:844}});
 await recorded.addInitScript(()=>{
   window.plays=[];
   const OriginalAudio=window.Audio;
   window.Audio=function(url){
     const audio=new OriginalAudio(url);
     audio.addEventListener("playing",()=>window.plays.push(audio));
     return audio;
   };
 });
 await recorded.goto(root+"/heroes");
 await recorded.getByRole("button",{name:"Classic",exact:true}).click();
 await recorded.locator(".studio-grid button").first().click();
 assert.equal(await recorded.evaluate(()=>window.plays.length),0);
 await recorded.getByRole("button",{name:"Random move with Fox",exact:true}).click();
 await recorded.waitForFunction(()=>window.plays[0]?.currentTime>0);
 assert.equal(await recorded.locator(".hero-voice-line").count(),0);assert.match(await recorded.locator(".cq-voice-announcement").textContent(),/\S/);
 await recorded.getByRole("button",{name:"Random move with Fox",exact:true}).click();
 await recorded.waitForFunction(()=>window.plays[1]?.currentTime>0);
 assert.ok(await recorded.evaluate(()=>window.plays[0].paused));
 await recorded.locator(".studio-grid button").filter({has:recorded.getByRole("img",{name:"Panda",exact:true})}).click();
 assert.ok(await recorded.evaluate(()=>window.plays[1].paused));assert.equal(await recorded.getByRole("region",{name:"Hero voice"}).locator(".hero-voice-line").count(),0);
 // The Join picker is not the edited surface; its speaker/stop controls remain.
 await recorded.goto(root+"/join?hero=fox");await enterJoinPicker(recorded);await recorded.getByRole("button",{name:"Hear hero message",exact:true}).click();await recorded.waitForFunction(()=>window.plays[0]?.currentTime>0);await recorded.getByRole("button",{name:"Stop hero message",exact:true}).click();assert.ok(await recorded.evaluate(()=>window.plays[0].paused));
 await recorded.close();
 console.log("PASS Studio model playback, matching greeting, replay and selection stop; Join speaker/stop preserved");
 // Test actual browser, no fake speech engine. Native local English voice may be missing in headless CI.
 const actual=await browser.newPage({viewport:{width:390,height:844}});
 await actual.goto(root+"/heroes");await actual.getByRole("button",{name:"Old Testament",exact:true}).click();await actual.locator(".studio-grid button").filter({has:actual.getByRole("img",{name:"Ruth",exact:true})}).click();
 await actual.getByRole("button",{name:"Random move with Ruth",exact:true}).click();const realPanel=actual.getByRole("region",{name:"Hero voice"});await actual.locator(".studio-hero-details > summary").click();await actual.locator(".studio-hero-details").getByRole("link",{name:"Ruth 1:16",exact:true}).waitFor();
 console.log("Actual browser local English voice count",await actual.evaluate(()=>window.speechSynthesis?.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith("en")).length??0));
 await actual.locator(".studio-stage").screenshot({path:"hero-voice-real-browser.png"});await actual.close();
}finally{await browser.close()}
