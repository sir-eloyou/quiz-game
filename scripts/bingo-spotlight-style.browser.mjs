import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const base="http://127.0.0.1:"+(process.env.PORT||3000);
const ticket="12345678-1234-4234-8234-123456789abc";
try{
 for(const width of [320,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await page.goto(base+"/watch#demo:"+ticket);
  await page.evaluate(ticket=>{
   const c=new BroadcastChannel("cq.demo."+ticket);
   const card=[10,27,36,54,72,6,28,44,48,75,9,21,37,57,62,4,20,33,49,63,13,24,39,51,67];
   const send=()=>c.postMessage({title:"Host demo · Simulated players",mode:"Scripture Bingo",
    phase:"reveal",round:5,total:5,left:0,players:[{name:"Player 9",hero:"fox",score:10}],
    action:{kind:"bingo",players:30,draws:2,winners:0,signal:{letters:["B","I"],near:0,progress:40},
     spotlight:{card,marked:[48,75],away:3,name:"Player 9",lastDraw:75}}});
   c.onmessage=send;send();setInterval(send,500);
  },ticket);
  const spot=page.getByRole("complementary",{name:"Bingo card spotlight"});
  await spot.waitFor();
  assert.equal(await spot.locator(".cq-spot-grid span").count(),25);
  assert.match(await spot.locator(".cq-spot-distance").innerText(),/40%/);
  const geometry=await spot.evaluate(el=>{
   const box=el.getBoundingClientRect(),head=el.querySelector(".cq-spot-header"),h=head.getBoundingClientRect();
   const parent=el.closest(".tv-bingo").getBoundingClientRect();
   return {cardCenter:box.x+box.width/2,parentCenter:parent.x+parent.width/2,
    headerCenter:h.x+h.width/2,children:[...head.children].map(n=>{const r=n.getBoundingClientRect();return r.x+r.width/2}),
    textAlign:getComputedStyle(head).textAlign};
  });
  assert(Math.abs(geometry.cardCenter-geometry.parentCenter)<=2,"card centered at "+width);
  assert.equal(geometry.textAlign,"center");
  assert(geometry.children.every(x=>Math.abs(x-geometry.headerCenter)<=2),"header centered at "+width);
  if(process.env.CQ_SPOT_SCREENSHOT&&width===1440)await spot.screenshot({path:process.env.CQ_SPOT_SCREENSHOT});
  await page.close();console.log("PASS centered Bingo spotlight",width);
 }
}finally{await browser.close()}
