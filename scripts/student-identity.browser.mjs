import { chromium } from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import server,{cookieValue,setTeacherFixture} from "./responsive-review-fixture.mjs";
const base="http://127.0.0.1:3000",mock="http://127.0.0.1:54321";
const fixtureCode="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",id="11111111-1111-4111-8111-111111111111",classId="22222222-2222-4222-8222-222222222222";
const classCard={id,className:"Cedar Lake Science · Grade 6",studentName:"Sample Student",verifiedAt:"2026-12-29T10:00:00Z"};
const ownerClass={id:classId,name:"Cedar Lake Science",studentCount:2,codeExpiresAt:null};
const progress={className:classCard.className,studentName:classCard.studentName,history:[{date:"2026-12-28T10:00:00Z",title:"Science review · Solar system",subject:"Science",score:800,rank:2,total:10,correct:8},{date:"2026-12-21T10:00:00Z",title:"Science basics",subject:"Science",score:900,rank:1,total:10,correct:9}]};
setTeacherFixture(ownerClass);
await new Promise(r=>server.listen(54321,"127.0.0.1",r));await mkdir("student-identity-preview",{recursive:true});const browser=await chromium.launch({headless:true});let checks=0;
const ensure=(x,msg)=>{assert.ok(x,msg);checks++};
const visible=async loc=>{await loc.first().waitFor({state:"visible",timeout:12000});checks++};
async function fixture(width,linked=false){
 const ctx=await browser.newContext({viewport:{width,height:Math.max(800,width>900?900:800)}});let isLinked=linked,status="verified",generated=false;
 await ctx.route("**/*",async r=>{
  const url=r.request().url();if(url.startsWith(mock+"/rest/v1/rpc/quest_my_class_access")){return r.fulfill({status:200,headers:{"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Content-Type":"application/json"},json:isLinked?[{key:"own-class",classId,name:classCard.className,joined:true,linkId:id,studentName:classCard.studentName,verifiedAt:classCard.verifiedAt}]:[]});}
  if(url.startsWith(mock+"/rest/v1/rpc/quest_student_identity")){
   const cors={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
   const {op,args}=r.request().postDataJSON();let data;
   if(op==="mine")data={classes:isLinked?[classCard]:[]};
   else if(op==="teacher_classes")data={classes:[{...ownerClass,codeExpiresAt:generated?"2027-01-05T10:00:00Z":null}]};
   else if(op==="link"){if(args.pin!=="123456"||args.code!==fixtureCode||args.student!=="0011")data={error:"Check your class code, student ID and PIN or ask your teacher for help."};else {isLinked=true;data={ok:true,id}}}
   else if(op==="progress")data=args.id===id&&isLinked?progress:{error:"Class access is unavailable."};
   else if(op==="teacher_roster")data={students:[{id:"0011",name:"Sample Student A",status,hasPIN:true},{id:"0012",name:"Sample Student B",status:"not_linked",hasPIN:true}]};
   else if(op==="teacher_code"){generated=true;data={code:fixtureCode,expiresAt:"2027-01-05T10:00:00Z"}}
   else if(op==="teacher_unlink"){status="reset_required";data={ok:true}}
   else data={error:"Unknown fixture request"};
   return r.fulfill({status:200,headers:cors,body:JSON.stringify(data)});
  }
  if(/^(data:|blob:)/.test(url)||url.startsWith(base)||url.startsWith(mock))return r.continue();
  return r.abort();
 });
 await ctx.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);const page=await ctx.newPage();page.on("dialog",d=>d.accept());await page.goto(base+"/my-classes");await visible(page.getByRole("heading",{name:"My Classes",exact:true}));
 await page.getByText("Loading your classes…").waitFor({state:"hidden",timeout:12000});return {page,ctx};
}
try{
 for(const width of [320,390,768,1024,1366]){
  const {page,ctx}=await fixture(width,true);
  await visible(page.getByText(classCard.className));await visible(page.getByText("✓ Verified student"));
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no responsive overflow "+width);
  ensure(await page.getByRole("link",{name:"My Progress",exact:true}).count()===1,"one per class");
  await page.screenshot({path:"student-identity-preview/classes-"+width+".png",fullPage:true});
  ensure((await page.getByRole("link",{name:"My Progress",exact:true}).getAttribute("href"))==="/student?link="+id+"&section=progress","direct verified class progress route");await visible(page.getByRole("link",{name:"My Collection",exact:true}));await visible(page.getByRole("link",{name:"Hero Shop",exact:true}));
  ensure(await page.locator('input[name="pin"]').count()===0,"linked progress no PIN prompt");
  if(width===390||width===1366)await page.screenshot({path:"student-identity-preview/rewards-links-"+width+".png",fullPage:true});
  await ctx.close();
 }
 const {page,ctx}=await fixture(390,false);
 await visible(page.getByText("No classes connected yet"));await page.screenshot({path:"student-identity-preview/empty-390.png",fullPage:true});
 await page.getByRole("button",{name:"Link a class"}).click();await visible(page.getByRole("heading",{name:"Link your class"}));
 const fill=async pin=>{await page.getByLabel("Class link code").fill(fixtureCode);await page.getByLabel("Student ID",{exact:true}).fill("0011");await page.locator('input[name="pin"]').fill(pin)};
 await fill("000000");ensure(await page.locator('input[name="pin"]').getAttribute("type")==="password","PIN masked by default");
 await page.getByRole("button",{name:"Show PIN"}).click();ensure(await page.locator('input[name="pin"]').getAttribute("type")==="text","reveal");await page.getByRole("button",{name:"Hide PIN"}).click();
 await page.screenshot({path:"student-identity-preview/link-form-390.png",fullPage:true});
 await page.getByRole("button",{name:"Verify & link class"}).click();await visible(page.getByRole("alert"));ensure(await page.locator('input[name="pin"]').inputValue()==="","PIN cleared after error");
 await fill("123456");await page.getByRole("button",{name:"Verify & link class"}).click();await visible(page.getByText("Class connected.",{exact:false}));await visible(page.getByText(classCard.className));
 ensure(await page.evaluate(()=>!JSON.stringify(localStorage).includes("123456")&&!JSON.stringify(sessionStorage).includes("123456")),"PIN not stored");
 await page.goto(base+"/classroom/classes/"+classId+"?tab=links");await visible(page.getByText("Sample Student A"));
 await page.getByRole("button",{name:"Generate new code"}).click();await page.getByRole("button",{name:"Confirm new code"}).click();await visible(page.getByText(fixtureCode));await page.screenshot({path:"student-identity-preview/teacher-390.png",fullPage:true});
 await page.getByRole("button",{name:"Unlink",exact:true}).click();await visible(page.getByRole("button",{name:"Confirm unlink"}));
 await page.getByRole("button",{name:"Confirm unlink"}).click();await visible(page.getByText("PIN reset required",{exact:true}));
 ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"teacher mobile responsive");
 await page.screenshot({path:"student-identity-preview/revoked-390.png",fullPage:true});await ctx.close();
 const desktop=await fixture(1366,true);await desktop.page.goto(base+"/classroom/classes/"+classId+"?tab=links");await visible(desktop.page.getByText("Sample Student A"));
 await desktop.page.screenshot({path:"student-identity-preview/teacher-1366.png",fullPage:true});await desktop.ctx.close();
 console.log("PASS "+checks+" built app synthetic browser checks: 320/390/768/1024/1366, verified direct class rewards links with no PIN, empty/link/error/success, PIN masked and cleared, teacher code and two-step unlink, no browser PIN storage.");
}finally{await browser.close();await new Promise(r=>server.close(r))}
