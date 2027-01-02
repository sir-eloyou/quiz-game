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
  assert.equal(await hub.getByRole("button",{name:/Find Game/}).count(),0);
  await hub.getByRole("button",{name:/Choose Hero/}).click();
  await hub.getByRole("heading",{name:"Choose your hero"}).waitFor();
  await hub.getByLabel("Nickname").fill("Sunny Owl");
  await hub.getByRole("button",{name:"Random hero"}).click();
  await hub.getByRole("button",{name:"Find Game",exact:true}).click();
  await p.getByRole("heading",{name:"Choose a Quiz"}).waitFor();
  await p.getByRole("link",{name:/Back to Choose Hero/}).click();
  await hub.getByRole("heading",{name:"Choose your hero"}).waitFor();
  assert.equal(await hub.getByRole("button",{name:"Find Game",exact:true}).count(),1);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await ctx.close();console.log("PASS Choose Hero → Find Game → Choose Quiz → Back",width);
 }
}finally{await browser.close()}
