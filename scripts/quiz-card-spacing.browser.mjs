import assert from "node:assert/strict";
import {chromium} from "playwright";
import server from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:"+(process.env.PORT||3000);
const quizzes=[
 {code:"11111111-2222-4333-8444-555555555555",title:"Come, Follow Me 2027 | Jan 11–17 | John 1",count:15,access:"public"},
 {code:"22222222-2222-4333-8444-555555555555",title:"Come, Follow Me 2027 | Jan 25–31 | Matthew 4 & Luke 4–5",count:15,access:"public"}
];
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try {
 for(const width of [320,390,768,1440]){
  const p=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await p.addInitScript(()=>sessionStorage.setItem("cq.home-match.nickname.v1","Orion"));
  await p.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===base)return route.continue();
   if(u.origin!=="http://127.0.0.1:54321")return route.abort();
   if(u.pathname.endsWith("/rpc/quest_access"))return route.fulfill({json:quizzes});
   if(u.pathname.endsWith("/rpc/quest_live_activity"))return route.fulfill({json:{items:[]}});
   return route.fulfill({json:[]});
  });
  await p.goto(base+"/match?flow=home&mode=classic&hero=random");
  const cards=p.locator(".match-home-quiz-grid button");
  await cards.first().waitFor();
  assert.equal(await cards.count(),2);
  for(const index of [0,1]){
   await cards.nth(index).click();
   assert.equal(await cards.nth(index).getAttribute("aria-pressed"),"true");
   const measurements=await cards.evaluateAll(nodes=>nodes.map(n=>{
    const box=n.getBoundingClientRect(),title=n.querySelector("strong").getBoundingClientRect();
    return {box:{top:box.top,bottom:box.bottom,left:box.left,right:box.right},titleBottom:title.bottom,
     chips:[...n.querySelectorAll(".match-home-quiz-meta small")].map(c=>{const r=c.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}})};
   }));
   for(const {box,titleBottom,chips} of measurements)for(const c of chips){
    assert(c.top>=titleBottom+4,JSON.stringify({width,box,c,titleBottom}));
    assert(c.bottom<=box.bottom-9&&c.left>=box.left+9&&c.right<=box.right-9,JSON.stringify({width,box,c}));
   }
  }
  await p.screenshot({path:(process.env.PROOF_DIR||"/tmp")+"/quiz-card-spacing-"+width+".png",fullPage:true});
  await p.close();console.log("PASS quiz badge inset and selection",width);
 }
} finally {await browser.close();server.close();}
