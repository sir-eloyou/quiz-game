import {clickHostSecondary} from "./host-control-helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const base="http://127.0.0.1:3000";
await fs.mkdir("phase3-rank-evidence",{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 for(const mode of ["Round Remix","Survival","Story"]){
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:"no-preference"});
  const page=await ctx.newPage();page.setDefaultTimeout(30000);
  const errors=[],blocked=[];page.on("pageerror",e=>errors.push(e.message));
  await ctx.route("**/*",r=>{const req=r.request(),url=req.url();
   if(url.startsWith(base)&&["GET","HEAD","OPTIONS"].includes(req.method())||/^(data:|blob:)/.test(url))return r.continue();
   blocked.push(req.method());return r.abort();
  });
  await page.goto(base+"/demo?mode=classic");
  const choices=page.getByRole("region",{name:"Classic challenge",exact:true}),choice=choices.getByRole("button",{name:mode,exact:true});
  await choice.click();assert.equal(await choice.getAttribute("aria-pressed"),"true");
  await choices.getByText("Rules",{exact:true}).click();
  await choices.getByText(/Accuracy grades stay unchanged/).waitFor();
  await clickHostSecondary(page,"Automatic round focus on");
  await page.getByRole("button",{name:/Start game/}).click();
  const reveal=page.getByRole("button",{name:/Reveal answers/});await reveal.waitFor();
  const challenge=page.getByRole("region",{name:"Challenge progress",exact:true});
  await challenge.getByText(new RegExp(mode+" · Round 1")).waitFor();
  await page.getByText(/Try a power for Ari/).waitFor();
  const freeze=page.getByRole("button",{name:/Freeze/});assert.equal(await freeze.count(),1);
  if(!await freeze.isDisabled())await freeze.click();
  await page.getByText(/30\s*\/\s*30 answered/).waitFor();await reveal.click();
  const board=page.locator(".round-review .rank-standings");await board.waitFor();
  await board.getByRole("button",{name:"Everyone",exact:true}).click();await board.locator(".rank-row").nth(29).waitFor({state:"attached"});
  assert.equal(await board.locator(".rank-row").count(),30);
  await page.waitForTimeout(1100);
  const scores=await board.locator(".rank-points").evaluateAll(nodes=>nodes.map(n=>Number(n.firstChild.textContent.replaceAll(",",""))));
  assert.deepEqual(scores,scores.slice().sort((a,b)=>b-a),"real challenge score order is unchanged");assert.ok(scores.some(x=>x>0),"confirmed nonzero challenge points");
  const hero=board.locator(".rank-row").first().locator(".race-hero");await hero.scrollIntoViewIfNeeded();
  const canvas=hero.locator("canvas[data-ready=true]");await canvas.waitFor({timeout:30000});
  const first=await canvas.evaluate(el=>el.toDataURL());let second=first;
  for(let i=0;i<8&&second===first;i++){await page.waitForTimeout(500);second=await canvas.evaluate(el=>el.toDataURL());}
  assert.notEqual(first,second,"actual Everyone hero animates with Phase 3 challenge");
  await challenge.waitFor({state:"attached"});assert.match(await challenge.innerText(),new RegExp(mode));
  await page.screenshot({path:"phase3-rank-evidence/"+mode.toLowerCase().replaceAll(" ","-")+"-everyone.png"});
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[],"synthetic demo never accesses real records");
  console.log("PASS Phase 3",mode,"30 fictional players, challenge progress/powers and Everyone 3D");
  await ctx.close();
 }
}finally{await browser.close()}
