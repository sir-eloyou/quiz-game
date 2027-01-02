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
 for(const [width,mobile,textScale] of [[320,true,1],[360,true,1],[390,true,1.5],[412,true,1],[768,false,1],[1440,false,1]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:mobile?3:1,isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce"});
  await p.addInitScript(()=>sessionStorage.setItem("cq.home-match.nickname.v1","Orion"));
  await p.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===base)return route.continue();
   if(u.origin!=="http://127.0.0.1:54321")return route.abort();
   if(u.pathname.endsWith("/rpc/quest_access"))return route.fulfill({json:quizzes});
   if(u.pathname.endsWith("/rpc/quest_live_activity"))return route.fulfill({json:{items:[{code:quizzes[0].code,online:2,waiting:2,joinMode:"classic",joinGroup:true}]}});
   return route.fulfill({json:[]});
  });
  await p.goto(base+"/match?flow=home&mode=classic&hero=random");
  if(textScale!==1)await p.addStyleTag({content:"html { font-size: "+(textScale*100)+"% !important; }"});
  await p.evaluate(()=>document.fonts.ready);
  const cards=p.locator(".match-home-quiz-grid button");
  await cards.first().waitFor();
  assert.equal(await cards.count(),2);
  for(const index of [0,1]){
   await cards.nth(index).click();
   assert.equal(await cards.nth(index).getAttribute("aria-pressed"),"true");
   const measurements=await cards.evaluateAll(nodes=>nodes.map(n=>{
    const box=n.getBoundingClientRect(),title=n.querySelector("strong").getBoundingClientRect();
    const content=n.querySelector(".match-home-quiz-card-content").getBoundingClientRect();
    return {box:{top:box.top,bottom:box.bottom,left:box.left,right:box.right},titleBottom:title.bottom,contentBottom:content.bottom,
     chips:[...n.querySelectorAll(".match-home-quiz-meta small")].map(c=>{const r=c.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}})};
   }));
   for(const {box,titleBottom,contentBottom,chips} of measurements)for(const c of chips){
    assert(c.top>=titleBottom+4,JSON.stringify({width,box,c,titleBottom}));
    assert(c.bottom<=box.bottom-(mobile?15:16)&&contentBottom<=box.bottom&&c.left>=box.left+10&&c.right<=box.right-10,JSON.stringify({width,box,c}));
   }
  }
  await p.screenshot({path:(process.env.PROOF_DIR||"/tmp")+"/quiz-card-spacing-"+width+"-"+textScale+".png",fullPage:true});
  await p.close();console.log("PASS quiz badge inset and selection",width,"mobile",mobile,"text scale",textScale);
 }
} finally {await browser.close();server.close();}
