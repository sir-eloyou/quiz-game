import {showDemoTV} from "./entry-controls.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright";
// Start the app without Supabase credentials. Both default demo routes must
// work without a login or a room code; shared rooms remain separate.
const base=process.env.BINGO_BASE||"http://127.0.0.1:3579";
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined,args:["--no-sandbox"]});
try{
 for(const width of [390,1366]){
  const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:"reduce"});
  const page=await ctx.newPage();const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/demos");
  await page.locator('a[href="/demo?mode=bingo"]').click();
  await page.getByRole("button",{name:"Open Player tab"}).waitFor();
  assert.ok(!page.url().includes("/login"));
  assert.ok(await page.getByRole("button",{name:"Two teams"}).isVisible());
  const [player]=await Promise.all([ctx.waitForEvent("page"),page.getByRole("button",{name:"Open Player tab"}).click()]);
  await player.getByText(/Waiting for the host to start/).waitFor();
  assert.ok(!player.url().includes("/login")&&!player.url().includes("/join"));
  await showDemoTV(page);
  const [tv]=await Promise.all([ctx.waitForEvent("page"),page.getByRole("button",{name:"Open demo TV"}).click()]);
  await tv.getByText("Scripture Bingo",{exact:true}).first().waitFor();
  assert.ok(tv.url().includes("#demo:"));
  await page.goto(base+"/demos");
  await page.locator('a[href="/demo/student?mode=bingo"]').click();
  await page.getByRole("heading",{name:"Play as Student",exact:true}).waitFor();
  await page.getByRole("button",{name:/Start playing/}).waitFor();
  assert.ok(!page.url().includes("/login")&&!page.url().includes("/join"));
  assert.deepEqual(errors,[]);
  await ctx.close();console.log("PASS local host, linked player, TV and independent student",width);
 }
}finally{await browser.close()}
