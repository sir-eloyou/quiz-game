import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-webgl"]});
const base="http://127.0.0.1:"+(process.env.PORT||3000);
try {
 for(const width of [320,390,768,1024,1440]) {
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await page.goto(base+"/");
  const actions=page.locator(".quest-landscape .pitch .actions");
  const join=await actions.getByRole("link",{name:"Join Game"}).boundingBox();
  const host=await actions.getByRole("link",{name:"Create / Host"}).boundingBox();
  assert(join&&host&&Math.abs(join.width-host.width)<=2,"equal action widths at "+width);
  assert(join.height>=44&&host.height>=44);
  if(width<=420)assert(host.y>=join.y+join.height,"stacked actions");
  else assert(Math.abs(host.y-join.y)<=2,"aligned row");
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.close();console.log("PASS home action alignment",width);
 }
}finally{await browser.close()}
