// Real built app and browser parsers. Only the classroom account and records are fixtures.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import server,{cookieValue} from "./ui-audit-fixture.mjs";
const {CREATOR_PORT,CREATOR_MOCK_PORT,DOCS,DOC_OUT,QUIZ_TEST_BROWSER}=process.env;
const base="http://127.0.0.1:"+CREATOR_PORT,mock="http://127.0.0.1:"+CREATOR_MOCK_PORT;

const browser=await chromium.launch({executablePath:QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl","--disable-dev-shm-usage"]});
await new Promise(r=>server.listen(Number(CREATOR_MOCK_PORT),"127.0.0.1",r));
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 await ctx.addCookies([{name:"sb-127-auth-token",url:base,value:cookieValue}]);
 const errors=[],blocked=[],recorded=[];
 await ctx.route("**/*",r=>{
  const req=r.request(),u=new URL(req.url());
  if(![base,mock].includes(u.origin))return r.abort();
  if(u.pathname==="/api/quiz-draft"){
   recorded.push(req.postDataJSON());
   return r.fulfill({status:503,json:{error:"Recording fixture only"}});
  }
  if(u.pathname==="/rest/v1/desk_docs"&&req.method()==="POST"){
   blocked.push(u.pathname);return r.abort();
  }
  return r.continue();
 });
 const page=await ctx.newPage();
 page.on("pageerror",e=>errors.push(e.message));
 page.setDefaultTimeout(20000);
 await page.goto(base+"/classroom");
 await page.locator("article").filter({hasText:"Synthetic science review"}).getByRole("button",{name:"Edit",exact:true}).click();
 const toggle=page.getByRole("button",{name:/Smart quiz creator/});
 await toggle.click();
 const smart=page.locator(".smart"),input=smart.locator('input[accept*=".pdf"]'),lesson=smart.getByPlaceholder(/Paste a lesson/);
 const prompt=smart.getByLabel("Prompt 1",{exact:true});
 const saved="Edited question to keep";
 const generate=smart.getByText("Generate locally",{exact:true});
 await lesson.fill("Mercury orbits the Sun in just eighty-eight days. Venus has an atmosphere rich in carbon dioxide. Neptune has extremely powerful winds. Mars has two small moons. Saturn has beautiful rings of ice.");
 await generate.click();await prompt.fill(saved);
 const alert=smart.getByRole("alert");
 const upload=name=>input.setInputFiles(DOCS+"/"+name);
 const picker=smart.locator(".lesson-picker");
 const range=picker.locator('input:not([type="checkbox"])');
 const btn=(name)=>picker.getByRole("button",{name,exact:true});
 const text=picker.locator("textarea");
 const apply=picker.getByRole("button",{name:/Use selected/});
 const count=picker.getByRole("status");
 const open=async name=>{
  await upload(name);await picker.getByText(name,{exact:true}).waitFor();
 };
 const cancel=async()=>{await btn("Cancel import").click();await picker.waitFor({state:"hidden"})};
 const prior="Existing lesson stays here after any rejected or cancelled import.";
 await lesson.fill(prior);
 const preserve=async(value=prior)=>{
  assert.equal(await lesson.inputValue(),value);assert.equal(await prompt.inputValue(),saved);
 };
 for(const [name,n] of [["80.docx",80],["100.pptx",100],["moved.pptx",100],["120.pdf",120]]){
  await open(name);
  const all=await text.inputValue();
  const expected=Array.from({length:n},(_,i)=>i+1);
  if(name==="moved.pptx")expected.unshift(expected.pop());
  const markers=v=>Array.from(v.matchAll(/Unit(\d+)/g),m=>Number(m[1]));
  assert.deepEqual(markers(all),expected);
  assert(await range.isVisible()&&await apply.isDisabled());
  await range.fill("8, 2–5, 4, 8, 1");
  assert.deepEqual(markers(await text.inputValue()),[1,2,3,4,5,8].map(i=>expected[i-1]));
  assert(await apply.isEnabled());
  assert((await count.innerText()).includes((await text.inputValue()).length.toLocaleString("en-US")));
  if(name==="120.pdf"){
   await btn("First pages that fit").click();
   assert.equal(await range.inputValue(),"1–19");
   await btn("Clear").click();assert(await apply.isDisabled());
   await btn("Select all").click();assert(await apply.isDisabled());
   for(const bad of ["0","121","1,,3","5-3"]){
    await range.fill(bad);await alert.waitFor();assert(await apply.isDisabled());
   }
   await range.fill("2–5, 8, 12–14");
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:900});
    await range.focus();await page.keyboard.press("Tab");
    assert(await btn("Select all").evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle!=="none"));
    const box=picker.getByRole("checkbox").first();
    await box.focus();await page.keyboard.press("Space");assert(await box.isChecked());
    await page.keyboard.press("Space");assert(!await box.isChecked());
    assert((await box.getAttribute("aria-label")).includes("page 1"));
    assert.equal(await count.getAttribute("aria-live"),"polite");
    assert((await count.innerText()).includes("8 pages selected"));
    assert(await picker.locator(".lesson-list label,button:visible").evaluateAll(els=>els.every(e=>e.getBoundingClientRect().height>=44)));
    if(width<=390){
     await btn("Preview text").click();await text.waitFor();
     await btn("Hide preview").click();
    }else assert(await text.isVisible());
    await picker.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
    const overflow=await page.evaluate(()=>Math.max(0,...[document.documentElement,document.querySelector(".smart"),document.querySelector(".lesson-picker")].map(el=>el.scrollWidth-el.clientWidth)));
    if(DOC_OUT)await page.screenshot({path:DOC_OUT+"-"+width+".png"});
    console.log("width",width,"overflow",overflow);assert(overflow<=1);
   }
   await page.setViewportSize({width:390,height:844});
   await apply.click();await btn("Keep lesson").click();await preserve();
   await apply.click();await page.keyboard.press("Escape");await picker.waitFor();await preserve();
  }
  await cancel();await preserve();
  console.log("PASS",name,n,all.length);
 }
 await open("blank.pdf");
 assert(!await range.isVisible());
 await picker.getByRole("button",{name:/Choose pages/}).click();
 await range.fill("2");assert(await apply.isDisabled());
 assert((await count.innerText()).includes("without readable text"));
 await range.fill("3");assert((await text.inputValue()).startsWith("Visible third"));
 await range.press("Escape");await picker.waitFor({state:"hidden"});await preserve();
 for(const length of [29,30,24000,24001]){
  await open("length"+length+".docx");
  assert.equal((await text.inputValue()).length,length);
  assert.equal(await apply.isEnabled(),length>=30&&length<=24000);
  if(length===24001){
   await btn("Edit excerpt").click();await text.fill("Y".repeat(24000));
   assert(await apply.isEnabled());await btn("Reset excerpt").click();assert(await apply.isDisabled());
  }
  await cancel();await preserve();
 }
 console.log("PASS blank, 29/30/24000/24001, editable excerpt and reset");
 for(const name of ["121.pdf","broken.pdf","broken.docx","broken.pptx","invalid.docx","expanded.docx","over.pdf","over.docx","over.pptx"]){
  await upload(name);await alert.waitFor();
  const message=await alert.innerText();
  if(name.startsWith("over."))assert.match(message,/10 MB/);
  if(name==="121.pdf")assert.match(message,/120 PDF/);
  if(name==="expanded.docx")assert.match(message,/expanded/);
  await preserve();console.log("PASS rejection",name);
 }
 for(const name of ["80.docx","100.pptx"]){
  await smart.evaluate(el=>{
   const observer=new MutationObserver(()=>{
    const button=Array.from(el.querySelectorAll("button")).find(b=>b.textContent==="Cancel import");
    if(button){observer.disconnect();button.click()}
   });
   observer.observe(el,{subtree:true,childList:true});
  });
  await upload(name);await smart.getByText(/Import cancelled/).waitFor();
  await preserve();console.log("PASS cancel",name);
 }
 await upload("120.pdf");await smart.getByRole("button",{name:"Cancel import"}).click();await preserve();
 await upload("120.pdf");await page.keyboard.press("Escape");await preserve();
 await upload("120.pdf");await toggle.click();await toggle.click();await preserve();
 await open("80.docx");await toggle.click();await toggle.click();assert.equal(await picker.count(),0);
 await upload("120.pdf");await open("moved.pptx");await page.waitForTimeout(1500);
 assert((await text.inputValue()).startsWith("Unit100"));
 await preserve();
 await range.fill("4,1,4");
 const selected=await text.inputValue();
 assert.deepEqual(selected.match(/Unit\d+/g),["Unit100","Unit003"]);
 await apply.click();await btn("Replace lesson").click();await preserve(selected);
 await generate.click();await smart.getByText("Keep preview").click();await preserve(selected);
 assert.equal(recorded.length,0);
 await ctx.grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
 await smart.getByText(/Use ChatGPT · Copy/).click();
 await smart.getByRole("button",{name:"Copy quiz prompt"}).click();
 await smart.getByText(/Prompt copied/).waitFor();
 const copied=await page.evaluate(()=>navigator.clipboard.readText());
 assert.equal(JSON.parse(copied.split("\n").at(-1)).lesson,selected);assert(!copied.includes("Unit002"));
 console.log("PASS copied prompt selection");
 await smart.getByText(/Generate with Gemini ·/).click();
 await smart.getByPlaceholder("For this request only").fill("synthetic-local-only-test");
 await smart.getByRole("checkbox",{name:/My Google/}).check();
 await smart.getByRole("button",{name:"Generate with Gemini",exact:true}).click();
 await alert.filter({hasText:"Recording fixture only"}).waitFor();
 assert.equal(recorded.length,1);assert.equal(recorded[0].source,selected);
 assert(!JSON.stringify(recorded).includes("Unit002"));
 await preserve(selected);
 assert(!await page.evaluate(()=>/Unit100|Unit002|synthetic-local-only-test/.test(JSON.stringify([localStorage,sessionStorage]))));
 await page.reload();await page.getByRole("button",{name:"Restore copy"}).click();
 await preserve("");assert.equal(await picker.count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log("PASS cancel, close, rapid re-import, overwrite, preview refusal, recorded selected payload only, draft recovery, no quiz saves");
}finally{await browser.close();server.close()}
