import assert from "node:assert/strict";
import {chromium} from "playwright";
const base="http://127.0.0.1:"+Number(process.env.JOIN_TEST_PORT||3000);
const browser=await chromium.launch({executablePath:process.env.QUIZ_TEST_BROWSER,args:["--disable-webgl","--no-sandbox"]});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:"reduce"});
 page.setDefaultTimeout(30000);
 let mode="Classic",phase="open",revoked=false;
 await page.route("**/*",async r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin===base)return r.continue();
   if(url.hostname!=="127.0.0.1"||!url.pathname.endsWith("/room_watch_action"))return r.abort();
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"*"};
   if(req.method()==="OPTIONS")return r.fulfill({headers,status:204});
   return r.fulfill({headers,json:revoked?null:{title:"Fixture",mode,phase,round:1,total:2,left:phase==="paused"?0:12000,prompt:mode+" public prompt",key:"PRIVATE_KEY",options:["PRIVATE_OPTION"],players:[{name:"Sample",score:0,hero:"fox"}]}});
 });
 await page.goto(base+"/watch#room:33333333-3333-4333-8333-333333333333",{timeout:120000});
 const signal=type=>page.evaluate(t=>window.dispatchEvent(new Event(t)),type);
 for(mode of ["Classic","Racing","Tug of War","Teams","Survival","Remix","Quest","Boss Battle"]){
   phase="open";await signal("online");
   const prompt=page.getByText(mode+" public prompt",{exact:true});
   await prompt.first().waitFor();
   assert(!/PRIVATE_/.test(await page.locator("body").innerText()));
   phase="paused";await signal("online");
   await page.getByText(/Paused/).first().waitFor();
   assert(!/Syncing|Time up|PRIVATE_/.test(await page.locator("body").innerText()));
   await signal("offline");await page.getByText(/Connection interrupted/).first().waitFor();
   assert.equal(await prompt.count(),0);
   const retry=page.getByRole("button",{name:"Retry now"});
   if(mode==="Classic" && process.env.TV_RETRY_SCREENSHOT)
     await page.screenshot({path:process.env.TV_RETRY_SCREENSHOT});
   phase="reveal";
   if (mode==="Classic") await retry.click();
   else await signal("online");
   await page.getByText(/Scores updated/).first().waitFor();
   await prompt.first().waitFor();
   if (mode==="Classic" && process.env.TV_SCREENSHOT)
     await page.screenshot({path:process.env.TV_SCREENSHOT});
   console.log("PASS",mode);
 }
 const visibility = hidden=>page.evaluate(value=>{
   Object.defineProperty(document,"hidden",{configurable:true,value});
   document.dispatchEvent(new Event("visibilitychange"));
 },hidden);
 await visibility(true);
 await page.getByText(/Reconnecting to the match/).waitFor();
 assert.equal(await page.getByText(/public prompt/).count(),0);
 revoked=true;
 await visibility(false);
 await page.getByText(/This TV link is unavailable/).waitFor();
 assert.equal(await page.getByRole("button",{name:"Retry now"}).count(),0);
 assert.equal(await page.getByText(/public prompt/).count(),0);
 console.log("PASS revoked");
}finally{await browser.close()}
