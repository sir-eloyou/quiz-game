import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
import fixture,{cookieValue,groupId} from "./unified-quiz-fixture.mjs";
const base="http://127.0.0.1:3000";
await new Promise(r=>fixture.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try{
 for(const width of [390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:850}});
  await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  const page=await ctx.newPage();await page.goto(base+"/classroom?tab=classes");
  const link=page.getByRole("link",{name:"Student Links",exact:true});
  await link.waitFor();
  assert.equal(await link.getAttribute("href"),"/classroom/classes/"+groupId+"?tab=links");
  const style=await link.evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,fg:s.color,height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width}});
  assert.equal(style.bg,"rgb(118, 229, 205)");assert.equal(style.fg,"rgb(16, 45, 48)");assert(style.height>=48);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await link.focus();assert.equal(await link.evaluate(el=>getComputedStyle(el).outlineStyle),"solid");
  await link.click();await page.waitForURL("**/classroom/classes/"+groupId+"?tab=links");
  await ctx.close();
 }
 console.log("PASS Student Links highlighted, keyboard focus, responsive sizing and class route");
}finally{await browser.close();await new Promise(r=>fixture.close(r))}
