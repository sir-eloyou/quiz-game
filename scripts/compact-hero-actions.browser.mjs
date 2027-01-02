import assert from "node:assert/strict";
import {chromium} from "playwright";
const base="http://127.0.0.1:"+(process.env.PORT||3000);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
try{
 for(const width of [320,390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  await ctx.route("http://127.0.0.1:54321/**",async r=>{
   const headers={"access-control-allow-origin":base,"access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS","content-type":"application/json"};
   const body=new URL(r.request().url()).pathname.endsWith("/quest_access")?[{code:"00000000-0000-4000-8000-000000000001",title:"Synthetic quiz",count:5,access:"public"}]:[];
   await r.fulfill({status:r.request().method()==="OPTIONS"?204:200,headers,body:JSON.stringify(body)});
  });
  const p=await ctx.newPage();await p.goto(base);
  const hub=p.locator("#game-hub");
  await hub.getByRole("button",{name:/Find Game/}).click();
  await hub.getByRole("heading",{name:"Choose your hero"}).waitFor();
  const next=hub.getByRole("button",{name:"Next: Choose a Quiz"}),back=hub.getByRole("button",{name:/All games/});
  const [n,b]=await Promise.all([next.boundingBox(),back.boundingBox()]);
  assert(n&&b&&Math.abs(n.height-b.height)<=1&&n.height>=44,"equal button height "+width);
  assert.equal(await next.innerText(),"Next: Quiz");
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no overflow "+width);
  await next.click();await p.getByRole("heading",{name:"Choose a Quiz"}).waitFor();
  await ctx.close();console.log("PASS compact hero actions",width);
 }
}finally{await browser.close()}
