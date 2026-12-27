import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import server,{cookieValue} from "./ui-audit-fixture.mjs";
const baseline=process.env.GUIDE_BASELINE==="1";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321",img="https://fixture.invalid/picture.svg";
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
const b=await chromium.launch({args:["--no-sandbox"]}),results=[];
try{
 for(const width of [390,768,1440]){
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
   if(!baseline){
     const teacher=page.getByRole("region",{name:"Question type guide "+q.kind,exact:true});
     const icon=teacher.getByRole("button",{name:"Question type guide",exact:true});
     assert.equal(await teacher.getByRole("button").count(),1);
     await icon.click();await teacher.locator(".qguide-panel").waitFor();
     assert.equal(await teacher.locator(".qguide-panel button, .qguide-panel input, .qguide-panel select").count(),0);
     await icon.press("Escape"); assert.equal(await icon.getAttribute("aria-expanded"),"false");
   }
   await page.getByRole("button",{name:"Student preview",exact:true}).click();
   const modal=page.locator(".overlay .sheet");
   const real=modal.getByRole("button",{name:"Submit answer",exact:true});
   const student=modal.getByRole("region",{name:"How to play "+q.kind,exact:true});
   await student.waitFor();
   if(baseline){
     await student.getByRole("button",{name:"Try a practice example"}).click();
     await student.getByText("Practice only · no score").waitFor();
     await modal.screenshot({path:`question-guide-evidence/before-${width}-${slug}-guide.png`});
     await student.getByRole("button",{name:"Close practice example"}).click();
   }else{
     const icon=student.getByRole("button",{name:"How to play",exact:true});
     assert.equal(await student.getByRole("button").count(),1,"one visible help control");
     assert.equal(await icon.getAttribute("aria-expanded"),"false");
     assert(await icon.evaluate(el=>el.getBoundingClientRect().height>=44&&el.getBoundingClientRect().width>=44),"touch target");
     await modal.screenshot({path:`question-guide-evidence/${width}-${slug}-closed.png`});
     await icon.focus();await icon.press("Enter");
     const panel=student.locator(".qguide-panel");await panel.waitFor();
     assert.equal(await icon.getAttribute("aria-expanded"),"true");
     assert((await panel.innerText()).trim().length>10,"static guidance not blank");
     assert.equal(await panel.locator("button,input,select,textarea").count(),0,"guidance is not a practice exercise");
     assert.equal(await student.getByText(/Practice only|Check practice|Try a practice example/).count(),0);
     assert(await real.isDisabled(),"opening guide cannot fill response");
     assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"no guide overflow");
     await modal.screenshot({path:`question-guide-evidence/${width}-${slug}-guide.png`});
     await icon.press("Escape");assert.equal(await icon.getAttribute("aria-expanded"),"false");
     assert(await icon.evaluate(el=>document.activeElement===el),"Escape restores focus");
     await icon.click();await panel.waitFor();await icon.click();await panel.waitFor({state:"hidden"});
   }
   const choices=modal.getByRole("group",{name:"Answer choices"});
   switch(q.kind){
    case "Multiple choice": await choices.getByRole("button",{name:"Mercury",exact:true}).click();break;
    case "True / false": await choices.getByRole("button",{name:"True",exact:true}).click();break;
    case "Multiple select": await choices.getByRole("button",{name:"Jupiter",exact:true}).click();await choices.getByRole("button",{name:"Saturn",exact:true}).click();break;
    case "Type answer": await modal.getByPlaceholder("Your answer").fill("Earth");break;
    case "Puzzle": for(const x of ["10","20","30"])await choices.getByRole("button",{name:x,exact:true}).click();break;
    case "Image quiz": await choices.getByRole("button",{name:"Circle",exact:true}).click();break;
    case "Poll": await choices.getByRole("button",{name:"Math",exact:true}).click();break;
    case "Matching": await choices.getByLabel("Match Hot").selectOption("Warm");await choices.getByLabel("Match Cold").selectOption("Cool");break;
    case "Pin image": await modal.getByRole("button",{name:/Select a location/}).press("Enter");break;
    case "Word cloud": await modal.getByPlaceholder("Your answer").fill("Curiosity");break;
   }
   assert(!await real.isDisabled(),"real response not ready");
   if(!baseline){ const icon=student.getByRole("button",{name:"How to play",exact:true}); await icon.click(); assert(!await real.isDisabled(),"guide cannot clear selected response"); await icon.click(); }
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
  if(!baseline&&width===390){
    timed.started=Date.now();
    await context.addInitScript(()=>sessionStorage.setItem("seat:1234567","fake-only-seat-token"));
    await page.goto(base+"/room/1234567?student=1");
    const guide=page.getByRole("region",{name:"How to play Multiple choice"});
    await guide.waitFor();
    const icon=guide.getByRole("button",{name:"How to play",exact:true});
    assert.equal(await icon.getAttribute("aria-expanded"),"false");
    const progress=page.locator("progress").first();
    const initial=await progress.evaluate(el=>el.value);
    await icon.click();
    await guide.getByText("The live timer continues while you read this guide.").waitFor();
    await page.screenshot({path:"question-guide-evidence/390-live-guide.png"});
    await page.waitForTimeout(1300);
    assert((await progress.evaluate(el=>el.value))<initial,"live timer did not continue");
    assert.equal(timed.answers.length,0,"guide sent a live answer");
    await icon.press("Escape");
    await page.getByRole("group",{name:"Answer choices"}).getByRole("button",{name:"Mercury",exact:true}).click();
    await page.getByRole("button",{name:"Submit answer",exact:true}).click();
    await page.getByText("✓ Answer saved",{exact:false}).waitFor();
    assert.deepEqual(timed.answers,[["o0"]]);
    console.log("PASS static guide leaves live timer running and sends no answer; real submit sends exactly one");
    results.push({width,kind:"Timed synthetic student",pass:true});
  }
  await context.close();
 }
}finally{await b.close();await new Promise(r=>server.close(r));await fs.writeFile("question-guide-evidence/report.json",JSON.stringify(results,null,2))}
