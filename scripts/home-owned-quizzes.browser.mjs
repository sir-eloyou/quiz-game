import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
import fixture,{cookieValue,copyId,originalId,archivedId,otherId,groupId,shareCode,shareId,writes,reads} from "./home-owned-quiz-fixture.mjs";
const base="http://127.0.0.1:3000";
await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try{
 for(const width of [390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:850}});
  await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  await ctx.route("**/room/1234567",r=>r.fulfill({contentType:"text/html",body:"<h1>Fixture lobby</h1>"}));
  const page=await ctx.newPage();
  await page.goto(base+"/library");
  await page.getByRole("button",{name:"Open navigation menu"}).click().catch(()=>{});
  const play=page.getByRole("link",{name:"Play",exact:true});
  assert.equal(await play.getAttribute("href"),"/#game-hub");
  await play.click();await page.waitForURL("**/#game-hub");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByText("Synthetic science review",{exact:true}).waitFor();
  assert(await page.getByText("Original scripture quiz",{exact:true}).isVisible());
  assert.equal(await page.getByText("Original science version",{exact:true}).count(),0);
  assert.equal(await page.getByText(/PRIVATE FOREIGN/).count(),0);
  assert.equal(await page.getByText("Archived classroom copy",{exact:true}).count(),0);
  const row=page.locator("li").filter({hasText:"Synthetic science review"});
  assert.equal(await row.getByRole("link",{name:"Host"}).getAttribute("href"),"/quizzes/"+copyId+"/host?mode=classic&source=desk");
  await row.getByRole("link",{name:"Host"}).click();
  await page.getByRole("heading",{name:"Host setup"}).waitFor();
  assert(await page.getByText(/Teacher Desk quiz/).isVisible());
  assert.equal(await page.getByRole("button",{name:/Scripture Bingo/}).isDisabled(),true);
  await page.getByRole("button",{name:/Tug of War/}).click();
  await page.getByRole("button",{name:/Create lobby/}).click();
  await page.waitForURL("**/room/1234567");
  assert.equal(writes.at(-2).data.op,"host");
  assert.equal(writes.at(-2).data.args.quiz.id,copyId);
  assert.equal(writes.at(-2).data.args.classId,groupId);
  assert.equal(writes.at(-1).data.op,"arena");assert.equal(writes.at(-1).data.args.count,3);
  await ctx.close();
 }
 const ctx=await browser.newContext();await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
 const page=await ctx.newPage();await page.goto(base+"/quizzes/"+otherId+"/host?source=desk");
 await page.getByRole("heading",{name:"This quiz is not here"}).waitFor();
 assert(reads.filter(x=>x.path==="/rest/v1/desk_docs").every(x=>x.params.owner?.startsWith("eq.")));
 await ctx.close();
}finally{await browser.close();await new Promise(r=>fixture.close(r))}
