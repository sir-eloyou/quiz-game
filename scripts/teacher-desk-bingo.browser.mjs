import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
import fixture,{cookieValue,copyId,groupId,writes} from "./home-owned-quiz-fixture.mjs";
const base="http://127.0.0.1:3000";
await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try{
 for(const width of [390,768,1440])for(const guest of [true,false]){
  const ctx=await browser.newContext({viewport:{width,height:900}});
  await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  await ctx.route("**/room/1234567",r=>r.fulfill({contentType:"text/html",body:"<h1>Fixture lobby</h1>"}));
  const page=await ctx.newPage();
  await page.goto(base+"/quizzes/"+copyId+"/host?source=desk&mode=bingo");
  await page.getByRole("heading",{name:"Host setup"}).waitFor();
  assert.equal(await page.getByRole("button",{name:/Scripture Bingo/}).getAttribute("aria-pressed"),"true");
  if(guest)await page.getByRole("radio",{name:/Guest \/ no class/}).check();
  else await page.getByLabel("Class roster").selectOption(groupId);
  const button=page.getByRole("button",{name:/Create lobby/});assert(await button.isEnabled());
  await button.click();await page.waitForURL("**/room/1234567");
  const req=writes.at(-1).data;assert.equal(req.op,"host_unified");assert.equal(req.args.source,"desk");
  assert.equal(req.args.mode,"bingo");assert.equal(req.args.quizId,copyId);
  assert.equal(req.args.classId,guest?null:groupId);
  assert.equal(req.args.prepared.length,req.args.sourceQuiz.questions.length);
  await ctx.close();
 }
 console.log("PASS Teacher Desk Bingo lobby at phone, tablet and desktop with guest and class");
}finally{await browser.close();await new Promise(r=>fixture.close(r))}
