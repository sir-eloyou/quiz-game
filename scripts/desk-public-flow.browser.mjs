import {chromium} from "playwright";
import assert from "node:assert/strict";
import fixture,{cookieValue,copyId,writes} from "./home-owned-quiz-fixture.mjs";
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:3000";
await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
try{
 for(const width of [390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:800}});
  await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  const page=await ctx.newPage();await page.goto(base+"/classroom?tab=quizzes");
  const link=page.getByRole("link",{name:"My Public Quizzes"});await link.waitFor({timeout:30000});
  assert.equal(await link.getAttribute("href"),"/classroom/public");
  assert.equal(await page.getByText("Host for",{exact:true}).count(),0);
  assert.equal(await page.getByRole("link",{name:"Host →",exact:true}).first().getAttribute("href"),"/quizzes/"+copyId+"/host?source=desk");
  await page.getByRole("button",{name:"Share to Public",exact:true}).first().click();
  const dialog=page.getByRole("dialog",{name:"Share quiz"});await dialog.waitFor();
  assert(await dialog.getByRole("button",{name:"Submit for Review"}).isVisible());
  assert.equal(await dialog.getByText("Anyone with link or code").count(),0);
  await dialog.getByRole("button",{name:"Close"}).click();
  await page.getByRole("button",{name:"Manage access",exact:true}).first().click();
  await dialog.getByText(/Expires/).waitFor();
  assert(await dialog.getByRole("button",{name:"Copy quiz link"}).isVisible());
  await dialog.getByRole("button",{name:"Close"}).click();
  assert.equal(writes.length,0,"opening controls never mutates access");
  await ctx.close();console.log("PASS desk public button, unified host and legacy access",width);
 }
}finally{await browser.close();await new Promise(r=>fixture.close(r));}
