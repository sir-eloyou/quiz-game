import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import {scriptureDemoBank,buildScriptureQuestions} from "../src/lib/scriptureDemo.ts";
import {generateBoard} from "../src/lib/wordSearch.ts";
const base="http://127.0.0.1:3000",mode=process.env.STUDENT_DEMO_MODE||"classic";
const modes=["classic","racing","boss","tug","quick","show","learn"],ordinal=modes.indexOf(mode),style=ordinal>=4;
const width=[1366,768,320,390,1366,768,390][ordinal],height=width<=390?844:900;
const target=["Matching","Multiple select","Puzzle","Type answer","True / false","Word search","Multiple choice"][ordinal];
let seed=ordinal*100+1;while(!buildScriptureQuestions(seed,generateBoard).some(q=>q.kind===target))seed++;
await fs.mkdir("student-demo-evidence",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
async function findWord(page,words){
 const cells=page.getByRole("group",{name:"Letter grid",exact:true}).getByRole("button"),letters=await cells.allTextContents(),n=Math.sqrt(letters.length);
 assert.equal(n,6);
 for(const word of words){
  let ends;
  for(let a=0;a<letters.length&&!ends;a++)for(const dy of [-1,0,1])for(const dx of [-1,0,1]){
   if(!dx&&!dy)continue;const y=Math.floor(a/n),x=a%n,bx=x+(word.length-1)*dx,by=y+(word.length-1)*dy;
   if(bx<0||bx>=n||by<0||by>=n)continue;
   if(Array.from({length:word.length},(_,i)=>letters[(y+i*dy)*n+x+i*dx]).join("")===word){ends=[a,by*n+bx];break;}
  }
  assert.ok(ends,"actual word appears in visible grid: "+word);
  await cells.nth(ends[0]).press("Enter");await cells.nth(ends[1]).press("Enter");
 }
}
async function choose(page,card,correct){
 const form=page.locator(".question-response");
 if(card.kind==="Matching"){
  for(let i=0;i<card.choices.length;i++)await form.getByRole("combobox",{name:"Match "+card.choices[i],exact:true}).selectOption(card.answers[correct?i:(i+1)%card.answers.length]);
 }else if(card.kind==="Type answer")await form.getByRole("textbox").fill(correct?card.answers[0]:"Not sure");
 else if(card.kind==="Word search")await findWord(page,correct?card.answers:[...card.answers.slice(0,-1),card.extras[0]]);
 else {
  const answers=card.kind==="Puzzle"?(correct?card.answers:[...card.answers.slice(1),card.answers[0]])
    :correct?card.answers:[card.choices.find(c=>!card.answers.includes(c))];
  for(const answer of answers)await form.getByRole("button",{name:answer,exact:true}).click();
 }
}
try{
 const ctx=await browser.newContext({viewport:{width,height},recordVideo:{dir:"student-demo-evidence",size:{width,height}}});
 const blocked=[],errors=[];
 await ctx.route("**/*",r=>{const q=r.request(),u=q.url();if((u.startsWith(base+"/")&&["GET","HEAD","OPTIONS"].includes(q.method()))||/^(data:|blob:)/.test(u))return r.continue();blocked.push(q.method());return r.abort();});
 // Deterministic opponent/lesson randomness only for synthetic browser run.
 await ctx.addInitScript(({seed})=>{Math.random=()=>seed/4294967296;},{seed});
 const page=await ctx.newPage();page.setDefaultTimeout(45000);page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"/demos");
 const title=["Classic","Racing Mode","Boss Battle","Tug of War","Quick Play","Game Show","Learning Mode"][ordinal];
 assert.equal(await page.getByRole("link",{name:title+" · Simulated classroom",exact:true}).count(),1);
 assert.equal(await page.getByRole("link",{name:/^Play as Student · /}).count(),7);
 if(mode==="classic")await page.screenshot({path:"student-demo-evidence/hub.png",fullPage:true});
 await page.getByRole("link",{name:"Play as Student · "+title,exact:true}).click();
 await page.getByRole("heading",{name:"Play as Student",exact:true}).waitFor();
 assert.equal(await page.getByText("11 ready · 5 questions",{exact:true}).count(),1);
 if(ordinal%2){await page.getByRole("button",{name:"30 opponents",exact:true}).click();await page.getByText("31 ready · 5 questions",{exact:true}).waitFor();}
 await page.screenshot({path:"student-demo-evidence/lobby.png"});
 const start=page.getByRole("button",{name:/Start playing/});await start.click();
 let score=0,wrongDone=false,timeoutDone=false;
 const types=new Set();
 for(let i=0;i<5;i++){
  const form=page.locator(".question-response");await form.waitFor({timeout:60000});
  const prompt=await form.getByRole("heading",{level:2}).innerText(),card=scriptureDemoBank.find(c=>c.prompt===prompt);
  assert.ok(card,"real scripture prompt: "+prompt);types.add(card.kind);
  assert.equal(await page.getByRole("button",{name:"Submit answer",exact:true}).isDisabled(),true);
  const help=form.getByRole("button",{name:"How to play "+card.kind,exact:true});assert.equal(await help.getAttribute("aria-expanded"),"false");await help.click();assert.equal(await help.getAttribute("aria-expanded"),"true");assert.equal(await form.getByRole("button",{name:/practice example/i}).count(),0);await help.click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no horizontal overflow");
  const tally=page.locator(".student-demo-score");assert.match(await tally.innerText(),new RegExp(score.toLocaleString("en-US").replace(/,/g,",")+" points"));
  if(i===0&&mode==="classic"){
   await page.getByRole("button",{name:"Pause timer",exact:true}).click();await page.getByText(/Paused · Your timer is frozen/).waitFor();
   await page.waitForTimeout(300);const bar=await page.locator("progress").getAttribute("value");await page.waitForTimeout(1300);assert.equal(await page.locator("progress").getAttribute("value"),bar);
   await page.getByRole("button",{name:"Resume timer",exact:true}).click();
  }
  const timeout=mode==="tug"&&!timeoutDone&&i===1;
  const correct=!wrongDone&&card.kind==="Multiple choice"?false:true;
  if(timeout){timeoutDone=true;await page.getByRole("heading",{name:"No answer",exact:true}).waitFor({timeout:70000});}
  else {
   await choose(page,card,correct);
   if(!correct)wrongDone=true;
   const submit=page.getByRole("button",{name:"Submit answer",exact:true});assert.equal(await submit.isEnabled(),true);
   await page.screenshot({path:"student-demo-evidence/"+(i+1)+"-"+card.kind.replaceAll(/[^a-zA-Z]/g,"-")+"-answer.png"});
   await submit.click();
   // A user who submits after the last bot can see the actual result immediately.
   await page.getByText(/Answer saved · Locked in/).or(page.getByRole("heading",{name:correct?/^Correct! \+/: "Try again next round",exact:!correct})).first().waitFor({timeout:60000});
   assert.equal(await page.getByRole("button",{name:"Submit answer",exact:true}).count(),0,"only one submission is possible");
   if(correct){const h=page.getByRole("heading",{name:/^Correct! \+/});await h.waitFor({timeout:60000});score+=Number((await h.innerText()).replace(/[^0-9]/g,""));}
   else await page.getByRole("heading",{name:"Try again next round",exact:true}).waitFor({timeout:60000});
  }
  assert.match(await page.locator(".student-demo-score").innerText(),new RegExp(score.toLocaleString("en-US")+" points"));
  await page.getByText(card.explanation+" · "+card.reference,{exact:false}).waitFor();
  // Actual score and rank board remain intact, including the player's identity.
  const ranks=page.getByRole("region",{name:"Leaderboard",exact:true});
  await ranks.getByRole("button",{name:"Everyone",exact:true}).click();
  assert.ok((await ranks.innerText()).includes("You"));
  await page.screenshot({path:"student-demo-evidence/"+(i+1)+"-result.png"});
  if(i===0){
   await page.getByRole("button",{name:"Auto Next on",exact:true}).click();
   const next=page.getByRole("button",{name:/Continue to next question/});await next.waitFor();
   await page.locator(".student-demo-results .primary:not(:disabled)").waitFor({timeout:60000});await page.waitForTimeout(1500);assert.equal(await next.isEnabled(),true);
   await next.click(); // explicit manual continuation
   await page.getByRole("button",{name:"Auto Next off",exact:true}).click();
  }else {
   await page.getByText(/Auto Next in/).waitFor({timeout:60000});
  }
  console.log("PASS",mode,i+1,card.kind,timeout?"timeout":correct?"correct":"wrong",score);
 }
 assert.equal(types.size,5);assert.ok(types.has("Word search"));assert.ok(wrongDone);if(mode==="tug")assert.ok(timeoutDone);
 if(mode!=="quick"){
  const podium=page.locator(".podium-cinema[data-stage=complete][open]");await podium.waitFor({timeout:60000});
  await page.screenshot({path:"student-demo-evidence/podium.png"});await podium.getByRole("button",{name:"Return to results",exact:true}).click();
 }
 await page.getByRole("heading",{name:new RegExp("You finished #\\d+ · "+score+" points")}).waitFor();
 assert.equal(await page.getByText("You wins!",{exact:true}).count(),0);
 if(await page.getByRole("heading",{name:/You finished #1 ·/}).count() && !(await page.getByText("Joint highest score",{exact:true}).count()))await page.locator(".podium-status").getByRole("heading",{name:"You win!",exact:true}).waitFor();
 await page.screenshot({path:"student-demo-evidence/final.png"});
 assert.equal(await page.getByText("View my quiz history →",{exact:true}).count(),0);
 await page.getByRole("button",{name:"Play demo again",exact:true}).click();
 await page.getByRole("heading",{name:"Play as Student",exact:true}).waitFor();
 assert.equal(await page.getByText(/You finished/).count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[],"student demo makes no real data or external requests");
 assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.includes("student-demo")||k.startsWith("seat:"))),false);
 const v=page.video();await ctx.close();if(v)await fs.rename(await v.path(),"student-demo-evidence/"+mode+"-full.webm");
}finally{await browser.close()}
