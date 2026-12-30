// Real built app and browser parsers. Only the classroom account and records are fixtures.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import server,{cookieValue} from "./ui-audit-fixture.mjs";
const {CREATOR_PORT,CREATOR_MOCK_PORT,DOCS,DOC_OUT,QUIZ_TEST_BROWSER}=process.env;
const base="http://127.0.0.1:"+CREATOR_PORT,mock="http://127.0.0.1:"+CREATOR_MOCK_PORT;
const baseline=process.argv[2]==="baseline";
const browser=await chromium.launch({executablePath:QUIZ_TEST_BROWSER,args:["--no-sandbox","--disable-webgl","--disable-dev-shm-usage"]});
await new Promise(r=>server.listen(Number(CREATOR_MOCK_PORT),"127.0.0.1",r));
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 await ctx.addCookies([{name:"sb-127-auth-token",url:base,value:cookieValue}]);
 const errors=[],blocked=[];
 await ctx.route("**/*",r=>{
  const req=r.request(),u=new URL(req.url());
  if(![base,mock].includes(u.origin))return r.abort();
  if(u.pathname==="/api/quiz-draft"||u.pathname==="/rest/v1/desk_docs"&&req.method()==="POST"){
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
 const ready=()=>page.waitForFunction(()=>!document.querySelector(".smart fieldset").disabled);
 const preserve=async text=>{
  assert.equal(await lesson.inputValue(),text);
  assert.equal(await prompt.inputValue(),saved);
 };
 for(const [name,n] of [["80.docx",80],["100.pptx",100],["moved.pptx",100],["120.pdf",120]]){
  const start=Date.now();
  await upload(name);await ready();
  const text=await lesson.inputValue();
  const units=Array.from(text.matchAll(/Unit(\d+)/g),m=>Number(m[1]));
  const expected=Array.from({length:n},(_,i)=>i+1);
  if(name==="moved.pptx")expected.unshift(expected.pop());
  const ordered=JSON.stringify(units)===JSON.stringify(expected);
  console.log(JSON.stringify({name,ms:Date.now()-start,chars:text.length,units:units.length,first:units[0],ordered}));
  if(!baseline||name!=="moved.pptx")assert(ordered,name);
  assert(text.length>24000);
  await smart.getByText(/Shorten the lesson/).waitFor();
  await generate.click();await alert.filter({hasText:/24,000/}).waitFor();
  await preserve(text);
 }
 const prior="Existing lesson stays here after any rejected or cancelled import.";
 await lesson.fill(prior);
 for(const name of ["121.pdf","broken.pdf","broken.docx","broken.pptx","invalid.docx","expanded.docx","over.pdf","over.docx","over.pptx"]){
  await upload(name);await ready();await alert.waitFor();
  const message=await alert.innerText();
  if(name.startsWith("over."))assert.match(message,/10 MB/);
  if(name==="121.pdf")assert.match(message,/120 PDF/);
  if(name==="expanded.docx")assert.match(message,/expanded/);
  await preserve(prior);console.log(JSON.stringify({name,message}));
 }
 const cancel=smart.getByRole("button",{name:"Cancel import"});
 if(baseline){
  await upload("120.pdf");
  console.log("cancel control",await cancel.count());
  await toggle.click();await ready();await toggle.click();
  console.log("retained source after hide",await lesson.inputValue()===prior);
 }else{
  for(const name of ["120.pdf","80.docx","100.pptx"]){
   // Small Office imports can finish before a second Playwright command arrives.
   // Activate the real button on insertion for Office, and click during PDF processing.
   if(name!=="120.pdf")await smart.evaluate(el=>{
    const observer=new MutationObserver(()=>{
     const button=Array.from(el.querySelectorAll("button")).find(b=>b.textContent==="Cancel import");
     if(button){observer.disconnect();button.click()}
    });
    observer.observe(el,{subtree:true,childList:true});
   });
   await upload(name);
   if(name==="120.pdf")await cancel.click({timeout:4000});
   await ready();
   await smart.getByText(/Import cancelled/).waitFor();
   await preserve(prior);
   console.log("cancelled",name);
  }
  await upload("120.pdf");await toggle.click();await ready();await toggle.click();
  await preserve(prior);
  await upload("moved.pptx");await ready();
  assert((await lesson.inputValue()).startsWith("Unit100"));
 }
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});
  await smart.locator("h2").first().evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
  const overflow=await page.evaluate(()=>Math.max(0,...[document.documentElement,document.querySelector(".smart"),document.querySelector(".smart fieldset")].map(el=>el.scrollWidth-el.clientWidth)));
  console.log("overflow",width,overflow);
  if(DOC_OUT)await page.screenshot({path:DOC_OUT+"."+process.argv[2]+"-"+width+".png"});
  if(!baseline)assert(overflow<=1);
 }
 await page.reload();await page.getByRole("button",{name:"Restore copy"}).click();
 assert.equal(await prompt.inputValue(),saved);
 assert.equal(await lesson.inputValue(),"");
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log("PASS preview recovery, no stored lesson, zero AI calls or quiz saves");
}finally{await browser.close();server.close()}
