import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const base="http://127.0.0.1:"+(process.env.PORT||3000);
const ticket="12345678-1234-4234-8234-123456789abc";
try{
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await page.goto(base+"/watch#demo:"+ticket);
  await page.evaluate(ticket=>{
   const channel=new BroadcastChannel("cq.demo."+ticket);
   const send=()=>channel.postMessage({title:"Host demo · Simulated players",mode:"Scripture Bingo",phase:"open",round:5,total:5,left:12000,players:[{name:"Player 1",hero:"fox",score:10}]});
   channel.onmessage=send;send();setInterval(send,500);
  },ticket);
  const music=page.getByRole("button",{name:/Game music/}), effects=page.getByRole("button",{name:/Game effects/});
  await music.waitFor({timeout:30000});
  assert(await effects.isVisible());
  await music.click();assert.equal(await music.getAttribute("aria-pressed"),"true");
  await effects.click();assert.equal(await effects.getAttribute("aria-pressed"),"true");
  await music.click();assert.equal(await music.getAttribute("aria-pressed"),"false");
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.close();console.log("PASS spectator audio controls",width);
 }
}finally{await browser.close()}
