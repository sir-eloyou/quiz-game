import assert from "node:assert/strict";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const browser=await chromium.launch({headless:true,executablePath:process.env.QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl","--disable-gpu","--disable-dev-shm-usage"]});
let checks=0;
try{
 for(const group of [true,false])for(const lostAccepted of [true,false]){
  const context=await browser.newContext({viewport:{width:group?390:768,height:800},reducedMotion:"reduce"});
  let phase="ready",submitted=false,writes=[],tokenSet=new Set(),polls=0;
  await context.addInitScript(()=>localStorage.setItem("cq-data-saver-v1","on"));
  await context.route("**/*",async route=>{
   const req=route.request(),url=req.url();
   if(url.startsWith(mock+"/rest/v1/rpc/")){
    const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const {op,args}=req.postDataJSON();let result;
    if(url.endsWith("/quest_access"))result=[{code:"TEST",title:"Fixture public quiz",count:2,access:"public"}];
    else if(url.endsWith("/quest_live_activity"))result={};
    else if(url.endsWith("/quest_group")||url.endsWith("/quest_match")){
     assert.equal(url.endsWith("/quest_group"),group);tokenSet.add(args.token);
     if(op!=="state")writes.push({op,round:args.round,answer:args.answer});
     if(op==="state")polls++;
     if(op==="ready")phase="open";
     if(op==="answer"&& !submitted){
      const answerCount=writes.filter(w=>w.op==="answer").length;
      if(answerCount===1){submitted=lostAccepted;return route.abort("failed");}
      submitted=true;
     }
     result={phase,submitted,left:18000,code:"TEST",mode:"classic",seat:0,title:"Public review fixture",round:0,total:2,players:[{hero:"fox",score:0,name:"Blue Comet",ready:phase==="open"},{hero:"panda",score:0,name:"Fixture player",ready:phase==="open"}],question:{kind:"Multiple choice",text:"Fixture choice",seconds:30,options:[{id:"a",text:"Alpha"},{id:"b",text:"Beta"}]}};
    }else result={};
    return route.fulfill({json:result,status:200,headers});
   }
   if(url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:"))return route.continue();return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);
  await page.goto(base+"/match",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Data Saver on",exact:true}).waitFor();checks++;
  if(!group)await page.getByRole("button",{name:"1 vs 1",exact:true}).click();
  await page.getByText(group?"Find group":"Find opponent",{exact:true}).click();
  await page.getByText("I’m ready",{exact:true}).click();
  await page.getByText("Alpha",{exact:true}).click();
  await page.getByText("Submit answer",{exact:true}).click();
  await page.getByText(/Answer locked/).waitFor();checks++;
  const sent=writes.filter(x=>x.op==="answer");
  assert.equal(sent.length,lostAccepted?1:2);checks++;
  assert(sent.every(x=>x.round===0&&x.answer[0]==="a"));checks++;
  assert.equal(tokenSet.size,1);checks++;
  assert(polls>0);checks++;
  await page.reload({waitUntil:"domcontentloaded"});await page.getByText(/Answer locked/).waitFor();checks++;
  assert.equal(writes.filter(x=>x.op==="answer").length,lostAccepted?1:2);checks++;
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));checks++;
  console.log("PASS",group?"group":"duel",lostAccepted?"accepted response lost":"unsent response retried");
  await context.close();
 }
 console.log("PASS",checks,"actual Find Match browser recovery checks, four scenarios");
}catch(e){console.error(e.message);process.exitCode=1}finally{await browser.close()}
