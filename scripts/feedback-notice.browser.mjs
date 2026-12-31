import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
try{
 for(const width of [390,1000]){
  const page=await browser.newPage({viewport:{width,height:800}});
  await page.goto("http://127.0.0.1:3579/demo/feedback-preview");
  const success=page.locator('.cq-feedback[data-tone="success"]');
  const error=page.getByRole("alert").filter({hasText:"Could not delete the quiz"});
  await success.waitFor();await error.waitFor();
  assert.match(await success.innerText(),/Quiz deleted/);
  assert.match(await error.innerText(),/Could not delete/);
  const tones=await page.locator(".cq-feedback").evaluateAll(els=>els.map(e=>getComputedStyle(e).backgroundColor));
  assert.equal(new Set(tones).size,4,"tones have distinct backgrounds");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.getByRole("button",{name:"Dismiss notification"}).click();
  assert.equal(await success.count(),0);
  await page.close();
  console.log("PASS feedback",width);
 }
}finally{await browser.close()}
