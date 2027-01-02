import assert from "node:assert/strict";
import {chromium,devices} from "playwright";
import server from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:"+(process.env.PORT||3000);
const quizzes=[
 {code:"11111111-2222-4333-8444-555555555555",title:"Come, Follow Me 2027 | Jan 11–17 | John 1",count:15,access:"public"},
 {code:"22222222-2222-4333-8444-555555555555",title:"Come, Follow Me 2027 | Jan 25–31 | Matthew 4 & Luke 4–5",count:15,access:"public"},
 {code:"33333333-2222-4333-8444-555555555555",title:"Come, Follow Me 2027 | Jan 18–24 | Matthew 3, Mark 1 & Luke 3",count:15,access:"public"},
 {code:"44444444-2222-4333-8444-555555555555",title:"Scripture".repeat(10),count:15,access:"public"},
 ...[5,6,7,8].map(i=>({code:String(i).repeat(8)+"-2222-4333-8444-555555555555",title:"Lesson "+i,count:15,access:"public"}))
];
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try {
 for(const [width,mobile,textScale] of [320,360,390,412,768,1440].flatMap(w=>[1,1.5].map(scale=>[w,w<500,scale]))){
  const p=await browser.newPage({...(mobile?devices["Pixel 7"]:{}),viewport:{width,height:900},deviceScaleFactor:mobile?3:1,isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce"});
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
  await p.addStyleTag({content:"html { -webkit-text-size-adjust:auto !important; font-size: "+(textScale*100)+"% !important; }"+(textScale>1?".match-home-quiz-meta small {font-size: .75rem !important}":"")});
  await p.evaluate(()=>document.fonts.ready);
  const cards=p.locator(".match-home-quiz-grid button");
  await cards.first().waitFor();
  assert.equal(await cards.count(),quizzes.length);
  for(const index of [0,2,3]){
   const selected=cards.nth(index);
   await selected.click();
   assert.equal(await selected.getAttribute("aria-pressed"),"true");
   await selected.locator(".match-quiz-selected").waitFor();
   await selected.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
   await p.evaluate(()=>document.fonts.ready);
   if(index===2||index===3)await p.screenshot({path:(process.env.PROOF_DIR||"/tmp")+"/quiz-card-spacing-"+width+"-"+textScale+"-"+index+".png",scale:"css"});
   const measurements=await cards.evaluateAll(nodes=>nodes.map(n=>{
    const box=n.getBoundingClientRect(),title=n.querySelector("strong").getBoundingClientRect();
    const content=n.querySelector(".match-home-quiz-card-content").getBoundingClientRect();
    return {titleLeft:title.left,titleRight:title.right,box:{top:box.top,bottom:box.bottom,left:box.left,right:box.right},titleBottom:title.bottom,contentBottom:content.bottom,
     chips:[...n.querySelectorAll(".match-home-quiz-meta small")].map(c=>{const r=c.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}})};
   }));
   assert.equal(measurements[2].chips.length,index===2?2:1);
   for(const {box,titleLeft,titleRight,titleBottom,contentBottom,chips} of measurements)for(const c of chips){
    assert(titleLeft>=box.left && titleRight<=box.right,JSON.stringify({width,box,titleLeft,titleRight}));
    assert(c.top>=titleBottom+4,JSON.stringify({width,box,c,titleBottom}));
    assert(c.bottom<=box.bottom-(mobile?18:19)&&contentBottom<=box.bottom&&c.left>=box.left+10&&c.right<=box.right-10,JSON.stringify({width,box,c}));
   }
  }

  await p.close();console.log("PASS quiz badge inset and selection",width,"mobile",mobile,"text scale",textScale);
 }
} finally {await browser.close();server.close();}
