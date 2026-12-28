import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import {buildScriptureQuestions} from "../src/lib/scriptureDemo.ts";
import {generateBoard} from "../src/lib/wordSearch.ts";
import {solveWordDemo} from "./scripture-demo-helpers.mjs";
const base="http://127.0.0.1:3000",mode=process.env.SCRIPTURE_MODE||"classic";
const style=["quick","show","learn"].includes(mode),target={classic:"Puzzle",racing:"Multiple select",boss:"Matching",tug:"Type answer",quick:"True / false",show:"Word search",learn:"Multiple choice"}[mode];
const ordinal=["classic","racing","boss","tug","quick","show","learn"].indexOf(mode);
const sizes=[1440,689,390,390,1440,689,390],width=sizes[ordinal],height=width===689?541:900;
let seed=ordinal*100+1;while(!buildScriptureQuestions(seed,generateBoard).some(q=>q.kind===target))seed++;
const questions=buildScriptureQuestions(seed,generateBoard);
await fs.mkdir("scripture-demo-evidence",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 const ctx=await browser.newContext({viewport:{width,height},recordVideo:{dir:"scripture-demo-evidence",size:{width,height}}});
 const blocked=[],errors=[];
 await ctx.route("**/*",r=>{const q=r.request(),u=q.url();if((u.startsWith(base+"/")&&["GET","HEAD","OPTIONS"].includes(q.method()))||/^(data:|blob:)/.test(u))return r.continue();blocked.push(q.method());return r.abort();});
 await ctx.addInitScript(({mode,style,seed})=>{
  const key="quiz.demo.scripture.v2:"+(style?"classic:"+mode:mode);
  if(!sessionStorage.getItem(key))sessionStorage.setItem(key,JSON.stringify({expires:Date.now()+7200000,value:{count:30,teamCount:mode==="tug"?2:0,racing:mode==="racing",arena:mode==="boss"||mode==="tug"?mode:null,seed,events:style?[{op:mode,at:Date.now()}]:[]}}));
 },{mode,style,seed});
 const page=await ctx.newPage();page.setDefaultTimeout(45000);page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"/demo?mode="+(style?"classic&presentation="+mode:mode));
 await page.getByText(/Five randomized scripture questions/).waitFor();
 await page.getByRole("button",{name:"Auto Next Questions · Manual",exact:true}).click();
 await page.getByRole("button",{name:"Off · Enable auto next",exact:true}).click();
 await page.getByRole("combobox",{name:"Results display"}).selectOption("5");
 await page.getByRole("button",{name:"Close Auto Next settings"}).click();
 await page.getByRole("button",{name:/Start game/}).click();
 const headings=[];
 for(let i=0;i<questions.length;i++){
  const q=questions[i],id=q.kind.toLowerCase().replaceAll(/[^a-z]+/g,"-");
  await page.getByRole("button",{name:/^Reveal answers/}).waitFor({timeout:45000});
  await page.getByRole("heading",{name:q.text,exact:true}).waitFor();
  assert.ok(await page.getByText(new RegExp((i+1)+"\\s*/\\s*5 · "+q.kind)).isVisible());
  headings.push(q.text);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no horizontal overflow");
  if(q.kind==="Word search"){
   const grid=page.getByRole("group",{name:"Letter grid",exact:true});assert.equal(await grid.getByRole("button").count(),36);
   assert.equal(await grid.locator("[data-mark=chosen]").count(),0,"open puzzle does not reveal answers");
  }
  if(q.kind==="Matching")await page.getByText("Match choices",{exact:true}).waitFor();
  if(q.kind==="Type answer")await page.getByText("Students type a short answer.",{exact:true}).waitFor();
  await page.screenshot({path:"scripture-demo-evidence/"+mode+"-"+(i+1)+"-"+id+"-question.png"});
  const review=page.locator(".round-review-banner");
  await review.getByText(/Auto Next in/).waitFor({timeout:60000});
  await page.locator(".stage-tools .primary:not(:disabled)").waitFor();
  await page.locator(".round-review .show-note").filter({hasText:q.note}).waitFor();
  await page.getByText(/30\s*\/\s*30 answered/).waitFor();
  if(q.kind==="Word search"){
   await page.getByText("Accepted · "+q.key.join(" / "),{exact:true}).waitFor();
   assert.ok(await page.locator(".word-grid [data-mark=chosen]").count()>0);
  }
  if(q.kind==="Type answer")await page.getByText("Accepted · "+q.key.join(" / "),{exact:true}).waitFor();
  const ranked=await page.locator(".round-review .rank-points").evaluateAll(nodes=>nodes.map(n=>Number(n.firstChild.textContent.replaceAll(",",""))));
  assert.ok(ranked.length>0&&ranked.every((n,j)=>Number.isFinite(n)&&(j===0||ranked[j-1]>=n)),"actual score order remains valid");
  await page.screenshot({path:"scripture-demo-evidence/"+mode+"-"+(i+1)+"-"+id+"-results.png"});
  console.log("PASS",mode,"round",i+1,q.kind,q.text,q.note);
 }
 if(mode==="quick"){
  const seats=page.locator(".reveal-podium:not(.modal-podium) .reveal-podium-seat[data-visible=true]");
  await seats.nth(2).waitFor({timeout:45000});assert.equal(await seats.count(),3);
  assert.equal(await page.locator(".podium-cinema[open]").count(),0,"Quick Play keeps its inline podium");
 }else{
  const podium=page.locator(".podium-cinema[data-stage=complete][open]");await podium.waitFor({timeout:45000});
  await podium.getByRole("button",{name:"Return to results",exact:true}).click();await podium.waitFor({state:"hidden"});
 }
 await page.getByRole("button",{name:"Review with class",exact:true}).click();
 const review=page.getByRole("dialog",{name:"Class review",exact:true});await review.waitFor();
 const rows=review.locator(".review-row");await rows.nth(4).waitFor();
 assert.equal(await rows.count(),5);const text=await rows.allTextContents();
 for(const prompt of headings)assert.equal(text.filter(t=>t.includes(prompt)).length,1,"review includes exact played prompt once");
 await page.screenshot({path:"scripture-demo-evidence/"+mode+"-exact-review.png"});
 await review.getByRole("button",{name:"Close",exact:true}).click();
 if(mode==="classic"){
  // Restore finished local session; no new question selection or mismatched review.
  await page.reload();
  const restored=page.locator(".podium-cinema[open]");await restored.waitFor();const skip=restored.getByRole("button",{name:"Skip reveal",exact:true});if(await skip.isVisible())await skip.click();await restored.getByRole("button",{name:"Return to results",exact:true}).click();await restored.waitFor({state:"hidden"});
  await page.getByRole("button",{name:"Review with class",exact:true}).click();await review.locator(".review-row").nth(4).waitFor();
  const reread=await review.locator(".review-row").allTextContents();for(const prompt of headings)assert.equal(reread.filter(t=>t.includes(prompt)).length,1);
  await page.goto(base+"/demo/word-search");await solveWordDemo(page,false);await page.screenshot({path:"scripture-demo-evidence/standalone-find.png"});
  await solveWordDemo(page,true);await page.screenshot({path:"scripture-demo-evidence/standalone-hunt.png"});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[],"synthetic demo never accesses real data or external service");
 await fs.writeFile("scripture-demo-evidence/"+mode+"-questions.json",JSON.stringify({seed,questions},null,2));
 const v=page.video();await ctx.close();if(v)await fs.rename(await v.path(),"scripture-demo-evidence/"+mode+"-full.webm");
}finally{await browser.close()}
