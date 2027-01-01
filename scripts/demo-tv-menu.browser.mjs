import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const base="http://127.0.0.1:"+(process.env.PORT||3000);
try{
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await page.addInitScript(()=>{window.open=(url)=>{window.__openedTv=String(url);return null;}});
  await page.goto(base+"/demo");
  const tv=page.getByRole("button",{name:"TV",exact:true});
  const start=page.getByRole("button",{name:/Start game/i});
  await tv.waitFor({timeout:30000});
  const size=await tv.boundingBox();
  assert(size&&size.height>=44&&size.width>=(width<650?66:98),"TV touch target");
  assert.equal(await page.locator(".host-room-toolbar").getByRole("button",{name:"TV",exact:true}).count(),1);
  assert.equal(await tv.locator(".demo-tv-chevron").count(),1);
  const before=await start.boundingBox();
  await tv.click();
  assert.equal(await tv.getAttribute("aria-expanded"),"true");
  const panel=page.getByRole("region",{name:"TV settings"});
  assert(await panel.isVisible());
  if(process.env.CQ_TV_SCREENSHOT&&width===1440)
   await page.screenshot({path:process.env.CQ_TV_SCREENSHOT,clip:{x:0,y:0,width:1440,height:500}});
  const bounds=await panel.boundingBox();
  assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width+1,"TV menu must stay in viewport");
  const after=await start.boundingBox();
  assert.deepEqual(after,before,"TV menu must not move Start game at "+width);
  await page.getByRole("checkbox",{name:/Show current question text/}).check();
  await page.keyboard.press("Escape");
  assert.equal(await tv.getAttribute("aria-expanded"),"false");
  await tv.click();
  assert(await page.getByRole("checkbox",{name:/Show current question text/}).isChecked());
  await page.getByRole("button",{name:"Open demo TV"}).click();
  assert.equal(await tv.getAttribute("aria-expanded"),"false");
  assert(await page.evaluate(()=>window.__openedTv?.startsWith("/watch#demo:")));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.close();
  console.log("PASS compact TV menu",width);
 }
}finally{await browser.close()}
