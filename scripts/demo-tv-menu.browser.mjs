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
  const before=await start.boundingBox();
  await tv.click();
  assert.equal(await tv.getAttribute("aria-expanded"),"true");
  assert(await page.getByRole("region",{name:"TV settings"}).isVisible());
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
