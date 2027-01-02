import assert from "node:assert/strict";
import {chromium} from "playwright";
import server,{cookieValue} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:"+(process.env.PORT||3000),out=process.env.PROOF_DIR||"/tmp";
const quiz={code:"11111111-2222-4333-8444-555555555555",title:"Come, Follow Me • The Good Samaritan and the Road to Jericho — Finding Strength in Difficult Times",count:25,access:"public"};
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
try{
for(const width of [320,390,768,1440]){
 const mode=width===390?"bingo":"racing";
 const p=await b.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
 const btn=name=>p.getByRole("button",{name,exact:true});
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"overflow "+width+" "+p.url());
 let report,match;
 await p.route("**/*",async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin===base)return r.continue();
  if(u.origin!=="http://127.0.0.1:54321")return r.abort();
  if(!u.pathname.includes("/rpc/"))return r.continue();
  const body=req.postDataJSON();
  if(u.pathname.endsWith("quest_access")){
   if(body.op==="report"){report=body.args;return r.fulfill({json:true})}
   return r.fulfill({json:body.op==="open"?quiz:[quiz]});
  }
  if(u.pathname.endsWith("quest_bingo_compatible"))return r.fulfill({json:body.p_codes.filter(code=>code===quiz.code)});
  if(u.pathname.endsWith("quest_live_activity"))return r.fulfill({json:{items:[{code:quiz.code,online:2,waiting:2,joinMode:mode,joinGroup:true}]}});
  if(body.op==="find")match=body.args;
  return r.fulfill({json:[]});
 });
 await p.goto(base);const hub=p.locator("#game-hub");
 await hub.waitFor();await p.evaluate(()=>document.fonts.ready);
 assert.equal(await hub.locator(".cq-hub-card").count(),5);
 assert.equal(await p.locator(".cq-live-grid").count(),0);
 const [join,host]=await Promise.all(["Join Game","Create / Host"].map(n=>p.getByRole("link",{name:n,exact:true}).boundingBox()));
 assert(Math.abs(join.width-host.width)<2);
 await fit();
 for(const n of ["Classic","Tug of War","Bingo","Boss Battle","Racing"]){
  const card=btn(n);await card.focus();await card.press("Enter");
  assert.equal(await card.getAttribute("aria-pressed"),"true");
  await hub.getByRole("heading",{name:n,exact:true}).waitFor();
  assert.equal(await hub.locator("details[open]").count(),0);
  assert.equal(await hub.getByRole("button",{name:/Find Game/}).count(),n==="Boss Battle"?0:1);
 }
 if(mode==="bingo")await btn("Bingo").click();
 await hub.screenshot({path:out+"/hub-"+width+".png"});
 await p.screenshot({path:out+"/home-"+width+".png",fullPage:true});
 await hub.locator("summary").click();assert.equal(await hub.getByRole("listitem").count(),3);
 await btn("Host game").click();await hub.getByRole("heading",{name:"Choose a quiz",exact:true}).waitFor();
 await btn("← All games").click();
 await hub.getByRole("button",{name:/Find Game/}).click();
 await p.getByLabel("Nickname").fill("Orion");
 const status=hub.getByRole("status").filter({hasText:"Selected:"});
 for(let i=0;i<3;i++){const old=await status.innerText();await btn("Random hero").click();assert.notEqual(await status.innerText(),old)}
 await fit();await hub.screenshot({path:out+"/hero-"+width+".png"});
 await hub.getByRole("button",{name:/Next: Choose a Quiz/}).click();await p.waitForURL("**/match?**");
 const params=new URL(p.url()).searchParams;
 assert.equal(params.get("mode"),mode);assert(!p.url().includes("Orion"));
 const search=p.getByLabel("Search public quizzes");await search.fill("nonexistent");await p.getByText("No quizzes match your search.").waitFor();await search.fill("Samaritan");
 await btn("Join waiting group").waitFor();await fit();
 assert(await p.locator(".match-home-quiz-meta small").first().evaluate(n=>n.scrollHeight<38&&n.scrollWidth<=n.clientWidth+1));
 await p.screenshot({path:out+"/quiz-"+width+".png",fullPage:true});
 await Promise.all([p.waitForRequest(r=>r.method()==="POST"&&r.postDataJSON()?.op==="find"),btn("Join waiting group").click()]);
 assert.equal(match?.hero,params.get("hero"));assert.equal(match?.nickname,"Orion");
 console.log("PASS home, mode, hero, quiz, waiting group",width);
 await p.goto(base+"/library");await btn("Report quiz").click();
 const dialog=p.getByRole("dialog",{name:"Report a concern"});
 const login=await dialog.getByRole("link").getAttribute("href");
 assert(!/Host Bingo|Study guide|Find match/.test(await dialog.innerText()));
 const next=new URL(login,base).searchParams.get("next");assert(next.startsWith("/library?report="));
 await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
 await p.context().addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 await p.goto(base+next);await dialog.waitFor();await dialog.locator("select").selectOption({index:1});
 await dialog.locator("textarea").fill("invalid@example.com");assert(await btn("Submit report").isDisabled());
 await dialog.locator("textarea").fill("Question three has a typo.");
 await fit();await p.screenshot({path:out+"/report-"+width+".png"});
 await btn("Submit report").click();await dialog.waitFor({state:"hidden"});assert.equal(report.code,quiz.code);
 console.log("PASS report",width);await p.context().close();
}
}finally{await b.close();server.close()}
