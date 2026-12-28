import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import server,{cookieValue} from "./ui-audit-fixture.mjs";
const baseline=process.env.GUIDE_BASELINE==="1";
const base=process.env.QUIZ_TEST_URL||"http://127.0.0.1:3000",mock="http://127.0.0.1:54321",img="https://fixture.invalid/picture.svg";
const def=(kind,text,options,key=[],image)=>({kind,text,options:options.map((o,i)=>({id:"o"+i,text:typeof o==="string"?o:o[0],match:typeof o==="string"?"":o[1]})),key,seconds:30,points:1000,note:"Synthetic explanation",image});
const questions=[
def("Multiple choice","Choose the closest planet.",["Mercury","Earth","Mars"],["o0"]),
def("True / false","Earth is a planet.",["True","False"],["o0"]),
def("Multiple select","Select the gas giants.",["Jupiter","Saturn","Earth"],["o0","o1"]),
def("Type answer","Write the name of our planet.",[],["Earth"]),
def("Puzzle","Order these numbers from smallest to largest.",["10","20","30"],[]),
def("Image quiz","Identify the shown shape.",["Circle","Triangle"],["o0"],img),
def("Poll","Choose your favorite class.",["Math","Science"],[]),
def("Matching","Match each word to its meaning.",[["Hot","Warm"],["Cold","Cool"]],[]),
def("Pin image","Select the center of the diagram.",[],["50","50"],img),
def("Word cloud","Share one word about learning.",[],[])
];
const quiz={id:"00000000-0000-4000-8000-000000000077",title:"Synthetic ten question types",subject:"Practice",grade:"6",quarter:"1",speed:true,bonus:false,mix:false,shuffle:false,questions};
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#173a51"/><circle cx="160" cy="90" r="60" fill="#9cefd7"/></svg>';
await fs.mkdir("question-guide-evidence",{recursive:true});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const b=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox"]}),results=[];
try{
 for(const width of [320,390,768,1366]){
  const context=await b.newContext({viewport:{width,height:1000},reducedMotion:"reduce"});
  await context.addCookies([{name:"sb-127-auth-token",url:base,value:cookieValue}]);
  const timed={started:0,answers:[]};
  await context.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url());
   if(req.url().startsWith(mock)&&url.pathname==="/rest/v1/rpc/classroom"&&req.method()==="POST"&&timed.started){
    const body=req.postDataJSON(),op=body.op;
    if(op==="answer")timed.answers.push(body.args.answer);
    else if(op!=="state")throw Error("Unexpected timed action "+op);
    const state={mine:"fake-seat",host:false,title:"Synthetic timed session",idx:0,total:1,left:Math.max(0,30000-(Date.now()-timed.started)),phase:"open",paused:false,countdown:0,q:{...questions[0],key:[]},board:[{id:"fake-seat",name:"Fake learner",score:timed.answers.length?1000:0,previous:0,streak:0,answered:!!timed.answers.length,look:{characterId:"ot-deborah",color:"blue",item:"none"}}]};
    return route.fulfill({status:200,contentType:"application/json",headers:{"Access-Control-Allow-Origin":base},body:JSON.stringify(op==="state"?state:{ok:true})});
   }
   if(req.url()===img)return route.fulfill({status:200,contentType:"image/svg+xml",body:svg});
   if(req.url().startsWith(mock)&&url.pathname==="/rest/v1/desk_docs"&&req.method()==="GET")return route.fulfill({status:200,contentType:"application/json",headers:{"Access-Control-Allow-Origin":base,"Content-Range":"0-0/1"},body:JSON.stringify([{kind:"quiz",data:quiz}])});
   if(req.url().startsWith(base)||req.url().startsWith(mock)||req.url().startsWith("blob:")||req.url().startsWith("data:"))return route.continue();
   return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);
  await page.goto(base+"/classroom");
  await page.getByRole("heading",{name:quiz.title}).waitFor();
  await page.getByRole("button",{name:"Edit",exact:true}).click();
  for(const [i,q] of questions.entries()){
   const slug=q.kind.toLowerCase().replaceAll(/[^a-z]+/g,"-");
   await page.locator(".studio aside button").nth(i).click();
   const teacher=page.getByRole("button",{name:"Question type guide "+q.kind,exact:true});
   await teacher.focus();await page.keyboard.press("Enter");
   const teacherPopup=page.getByRole("dialog",{name:"Question type guide "+q.kind,exact:true});
   await teacherPopup.waitFor();assert.equal(await teacherPopup.getByText("Question type guide",{exact:true}).isVisible(),true);
   assert.equal(await teacherPopup.getByRole("button",{name:/practice example/i}).count(),0);
   await page.screenshot({path:`question-guide-evidence/${width}-${slug}-teacher-help.png`});
   await page.keyboard.press("Escape");await teacherPopup.waitFor({state:"hidden"});
   assert.ok(await teacher.evaluate(n=>document.activeElement===n),"teacher Escape restores focus");
   await page.getByRole("button",{name:"Student preview",exact:true}).click();
   const modal=page.locator(".overlay .sheet"),real=modal.getByRole("button",{name:"Submit answer",exact:true});
   const student=modal.getByRole("button",{name:"How to play "+q.kind,exact:true});
   const sizes=await student.evaluate(el=>{const a=el.getBoundingClientRect(),g=el.firstElementChild.getBoundingClientRect();return [a.width,a.height,g.width,g.height,getComputedStyle(el).backgroundColor]});
   assert.ok(sizes[0]>=44&&sizes[1]>=44&&sizes[2]<=21&&sizes[3]<=21,"compact icon on 44px hit target");assert.equal(sizes[4],"rgba(0, 0, 0, 0)");
   await student.click();
   const popup=page.getByRole("dialog",{name:"How to play "+q.kind,exact:true});
   await popup.waitFor();assert.ok(await real.isDisabled(),"help does not prefill response");
   assert.equal(await popup.getByRole("button").count(),1,"guide only, no illustration practice");
   assert.ok(await popup.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}),"popup within viewport");
   await page.screenshot({path:`question-guide-evidence/${width}-${slug}-student-help.png`});
   await popup.getByRole("button",{name:"Close guide",exact:true}).click();await popup.waitFor({state:"hidden"});
   assert.ok(await student.evaluate(el=>el===document.activeElement),"close restores focus");assert.ok(await real.isDisabled());
   const choices=baseline?modal.locator(".choices"):modal.getByRole("group",{name:"Answer choices"});
   switch(q.kind){
    case "Multiple choice": await choices.getByRole("button",{name:"Mercury",exact:true}).click();break;
    case "True / false": await choices.getByRole("button",{name:"True",exact:true}).click();break;
    case "Multiple select": await choices.getByRole("button",{name:"Jupiter",exact:true}).click();await choices.getByRole("button",{name:"Saturn",exact:true}).click();break;
    case "Type answer": await modal.getByPlaceholder("Your answer").fill("Earth");break;
    case "Puzzle": for(const x of ["10","20","30"])await choices.getByRole("button",{name:x,exact:true}).click();break;
    case "Image quiz": await choices.getByRole("button",{name:"Circle",exact:true}).click();break;
    case "Poll": await choices.getByRole("button",{name:"Math",exact:true}).click();break;
    case "Matching": if(baseline){await choices.locator("select").nth(0).selectOption("Warm");await choices.locator("select").nth(1).selectOption("Cool");}else{await choices.getByLabel("Match Hot").selectOption("Warm");await choices.getByLabel("Match Cold").selectOption("Cool");}break;
    case "Pin image": if(baseline)await modal.locator(".target").click();else await modal.getByRole("button",{name:/Select a location/}).press("Enter");break;
    case "Word cloud": await modal.getByPlaceholder("Your answer").fill("Curiosity");break;
   }
   assert(!await real.isDisabled(),"real response not ready");
   if(!baseline){
    const layout=await modal.evaluate(el=>{
     const rects=[...el.querySelectorAll(".question-choice")].map(b=>b.getBoundingClientRect());
     const controls=[...el.querySelectorAll(".question-choices")];
     return {overflow:el.scrollWidth>el.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1,heights:rects.map(r=>Math.round(r.height)),empty:controls.some(x=>!x.children.length)};
    });
    assert(!layout.overflow,"question preview overflow");
    assert(!layout.empty,"empty choice grid creates extra spacing");
    if(layout.heights.length>1)assert(Math.max(...layout.heights)-Math.min(...layout.heights)<=2,"answer tile heights changed when selected");
   }
   await modal.screenshot({path:`question-guide-evidence/${baseline?"before-":""}${width}-${slug}-answer.png`});
   await real.click();await modal.getByText(/Key ·/).waitFor();
   await modal.getByRole("button",{name:"Close preview"}).click();
   results.push({width,kind:q.kind,pass:true});
   console.log("PASS",width,q.kind);
  }
  // Actual anonymous demo routes for host, local solo practice and Word Search.
  await page.goto(base+"/demo?mode=classic");
  await page.getByRole("button",{name:/^Start game/}).click();
  const hostHelp=page.locator(".qguide-icon").first();await hostHelp.waitFor({timeout:45000});await hostHelp.click();
  const hostPopup=page.getByRole("dialog",{name:/How to play /});await hostPopup.waitFor();
  await hostPopup.getByText("Host guidance",{exact:true}).waitFor();await page.screenshot({path:`question-guide-evidence/${width}-host-help.png`});
  await page.keyboard.press("Escape");await hostPopup.waitFor({state:"hidden"});
  await page.goto(base+"/demo/local-play");
  await page.getByRole("button",{name:"Start Classic",exact:true}).click();
  const soloHelp=page.getByRole("button",{name:"How to play Multiple choice",exact:true});await soloHelp.click();
  const soloPopup=page.getByRole("dialog",{name:"How to play Multiple choice",exact:true});await soloPopup.getByText("Tap one answer. Your choice is submitted immediately.").waitFor();
  await page.screenshot({path:`question-guide-evidence/${width}-solo-help.png`});await page.keyboard.press("Escape");await soloPopup.waitFor({state:"hidden"});
  await page.goto(base+"/demo/word-search");
  await page.getByRole("button",{name:"Find the Answer",exact:true}).click();
  const wordHelp=page.getByRole("button",{name:"How to play Word search",exact:true});await wordHelp.click();
  const wordPopup=page.getByRole("dialog",{name:"How to play Word search",exact:true});await wordPopup.waitFor();
  await page.screenshot({path:`question-guide-evidence/${width}-word-search-help.png`});await page.keyboard.press("Escape");await wordPopup.waitFor({state:"hidden"});
  assert.equal(await page.getByText("Show hint",{exact:true}).count(),1,"puzzle clue remains separate");
  results.push({width,kind:"Host, Solo, Word Search demo guides",pass:true});
  if(!baseline&&width===390){
    timed.started=Date.now();
    await context.addInitScript(()=>sessionStorage.setItem("seat:1234567","fake-only-seat-token"));
    await page.goto(base+"/room/1234567?student=1");
    const guide=page.getByRole("button",{name:"How to play Multiple choice",exact:true});
    await guide.waitFor();assert.equal(await guide.getAttribute("aria-expanded"),"false");
    const progress=page.locator("progress").first(),initial=await progress.evaluate(el=>el.value);
    await guide.click();const popup=page.getByRole("dialog",{name:"How to play Multiple choice",exact:true});await popup.waitFor();
    await popup.getByText("The timer keeps running while this guide is open.").waitFor();
    await page.screenshot({path:"question-guide-evidence/390-real-route-student-help.png"});
    await page.waitForTimeout(1400);assert((await progress.evaluate(el=>el.value))<initial,"live timer did not continue");
    assert.equal(timed.answers.length,0,"guide sent a live answer");
    await page.keyboard.press("Escape");await popup.waitFor({state:"hidden"});assert.ok(await guide.evaluate(el=>el===document.activeElement));
    await page.getByRole("group",{name:"Answer choices"}).getByRole("button",{name:"Mercury",exact:true}).click();
    await page.getByRole("button",{name:"Submit answer",exact:true}).click();
    await page.getByText("✓ Answer saved",{exact:false}).waitFor();
    assert.deepEqual(timed.answers,[["o0"]]);
    console.log("PASS optional guide leaves live timer running and sends no answer; real submit sends exactly one");
    results.push({width,kind:"Timed synthetic student",pass:true});
  }
  await context.close();
 }
}finally{await b.close();await new Promise(r=>server.close(r));await fs.writeFile("question-guide-evidence/report.json",JSON.stringify(results,null,2))}
