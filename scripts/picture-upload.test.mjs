import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium,webkit} from "playwright";
import server,{cookieValue,ownerId} from "./ui-audit-fixture.mjs";
const base="http://127.0.0.1:3000", mock="http://127.0.0.1:54321";
const baseline=process.env.UPLOAD_BASELINE==="1";
await fs.mkdir("picture-upload-evidence",{recursive:true});
await new Promise(r=>server.listen(54321,"127.0.0.1",r));
const results=[];
let activeFixture;
const oldHandler=server.listeners("request")[0];
server.removeListener("request",oldHandler);
server.on("request",async(req,res)=>{
 const url=new URL(req.url,mock),prefix="/storage/v1/object/quiz-media/",sign="/storage/v1/object/sign/quiz-media/";
 const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
 const json=(body,status=200)=>{res.writeHead(status,{...headers,"Content-Type":"application/json"});res.end(JSON.stringify(body));};
 if(url.pathname.startsWith(prefix)&&req.method==="OPTIONS"){res.writeHead(204,headers);return res.end();}
 if(url.pathname.startsWith(prefix)&&req.method==="POST"){
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const data=await new Request(url,{method:"POST",headers:req.headers,body:Buffer.concat(chunks)}).formData();
   const file=[...data.values()].find(x=>typeof x!=="string");
   assert(file,"expected multipart picture");
   const key=decodeURIComponent(url.pathname.slice(prefix.length)),bytes=Buffer.from(await file.arrayBuffer()),mime=file.type;
   const validMime=["image/jpeg","image/png","image/webp"].includes(mime);
   const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[mime];
   activeFixture.attempts.push({key,bytes:bytes.length,mime});
   if(file.size>1_500_000)return json({statusCode:"413",message:"The object exceeded the maximum allowed size",error:"Payload too large"},413);
   if(!file.size||!validMime||!key.startsWith(ownerId+"/")||!key.endsWith("."+ext))return json({statusCode:"400",message:"Empty image or MIME/extension mismatch"},400);
   if(activeFixture.failNext){activeFixture.failNext=false;return json({message:"Network timeout",error:"Network timeout"},503);}
   activeFixture.uploads.set(key,{bytes,mime});return json({Key:"quiz-media/"+key,Id:"synthetic"});
  }catch(e){return json({message:String(e)},500);}
 }
 if(req.method==="GET"&&url.pathname.startsWith(sign)){
  const obj=activeFixture?.uploads.get(decodeURIComponent(url.pathname.slice(sign.length)));
  if(obj){res.writeHead(200,{"Content-Type":obj.mime,"Content-Length":obj.bytes.length,"Access-Control-Allow-Origin":base,"Cache-Control":"no-store"});return res.end(obj.bytes);}
 }
 return oldHandler(req,res);
});
try {
 for(const [name,engine,width] of baseline?[["chromium",chromium,1440]]:[["chromium",chromium,1440],["webkit",webkit,768]]) {
  const browser=await engine.launch();
  try {
  const context=await browser.newContext({viewport:{width,height:1024},hasTouch:name==="webkit",reducedMotion:"reduce"});
  await context.addCookies([{name:"sb-127-auth-token",value:cookieValue,url:base}]);
  // Simulate an encoder without WebP support, as can happen on Safari.
  await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(cb,type,quality){return original.call(this,cb,type==="image/webp"?"image/png":type,quality)};});
  const uploads=new Map(), attempts=[], docs=[];activeFixture={uploads,attempts,failNext:false};
  // Do not intercept multipart requests: WebKit interception can omit actual file payload bytes.
  await context.route(url=>!url.href.startsWith(mock+"/storage/v1/object/quiz-media/"),async route=>{
   const req=route.request(), url=new URL(req.url());
   if(req.url().startsWith(base)||req.url().startsWith("data:")||req.url().startsWith("blob:")) return route.continue();
   if(!req.url().startsWith(mock))return route.abort();
   const headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
   const json=(body,status=200)=>route.fulfill({status,headers,contentType:"application/json",body:JSON.stringify(body)});
   if(req.method()==="OPTIONS") return route.fulfill({status:204,headers});
   if(url.pathname==="/rest/v1/desk_docs"&&req.method()==="POST"){docs.push(req.postDataJSON());return route.fulfill({status:201,headers,body:""});}
   const prefix="/storage/v1/object/quiz-media/";
   const sign="/storage/v1/object/sign/quiz-media/";
   if(url.pathname.startsWith(sign)&&req.method()==="POST"){
    const key=decodeURIComponent(url.pathname.slice(sign.length));
    return json({signedURL:"/object/sign/quiz-media/"+key+"?token=fixture"});
   }
   if(url.pathname.startsWith(sign)&&req.method()==="GET"){
    return route.continue();
   }
   return route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(15000);
  await page.goto(base+"/classroom?create=1");
  await page.getByPlaceholder("Name your quiz").fill("Synthetic picture QA");
  await page.getByPlaceholder("Ask your question…").fill("Put these events from Noah’s story in the correct order.");
  await page.getByLabel("Question type",{exact:true}).selectOption("Puzzle");
  await page.getByPlaceholder("Choice 1").fill("Noah builds the ark");
  await page.getByPlaceholder("Choice 2").fill("Noah and his family enter the ark");
  await page.getByRole("button",{name:"＋ Add choice",exact:true}).click();
  await page.getByPlaceholder("Choice 3").fill("The flood waters come");
  await page.getByRole("button",{name:"＋ Add choice",exact:true}).click();
  await page.getByPlaceholder("Choice 4").fill("The rainbow appears");
  if(!baseline){
    await page.screenshot({path:`picture-upload-evidence/puzzle-teacher-${name}.png`,fullPage:true});
    await page.evaluate(()=>{window.__qaRandom=Math.random;Math.random=()=>0;});
    await page.getByRole("button",{name:"Student preview",exact:true}).click();
    const preview=page.locator(".overlay .sheet");
    await preview.getByRole("heading",{name:"Put these events from Noah’s story in the correct order."}).waitFor();
    const actual=await preview.locator(".choices button").allTextContents();
    assert.notDeepEqual(actual,["Noah builds the ark","Noah and his family enter the ark","The flood waters come","The rainbow appears"]);
    await page.screenshot({path:`picture-upload-evidence/puzzle-student-${name}.png`,fullPage:true});
    for(const option of ["Noah builds the ark","Noah and his family enter the ark","The flood waters come","The rainbow appears"]) await preview.getByRole("button",{name:option,exact:true}).click();
    await preview.getByRole("button",{name:"Submit answer"}).click();
    await preview.getByText(/Key ·/).waitFor();
    await preview.getByRole("button",{name:"Close preview"}).click();
    await page.evaluate(()=>{Math.random=window.__qaRandom;delete window.__qaRandom;});
  }
  const files=await page.evaluate(async()=>{
   async function make(w,h,noise){
    const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d"),d=ctx.createImageData(w,h);let seed=131;
    for(let i=0;i<d.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;d.data[i]=noise?seed>>>24:40;d.data[i+1]=noise?seed>>>16&255:130;d.data[i+2]=noise?seed>>>8&255:225;d.data[i+3]=noise?255:(i%12===0?0:255);}
    ctx.putImageData(d,0,0);
    return c.toDataURL("image/png").split(",")[1];
   }
   const noisy=await make(1280,1280,true),small=await make(300,180,false);
   return {noisy,small};
  });
  const noisy={name:"large.png",mimeType:"image/png",buffer:Buffer.from(files.noisy,"base64")},small={name:"transparent.png",mimeType:"image/png",buffer:Buffer.from(files.small,"base64")};
  assert(noisy.buffer.length>1_500_000);
  if(baseline){
    await page.locator('.upload input[type=file]').first().setInputFiles(noisy);
    await page.locator(".upload").first().filter({hasText:"The object exceeded the maximum allowed size"}).waitFor();
    assert(attempts[0].bytes>1_500_000);
    await page.screenshot({path:`picture-upload-evidence/before-${name}.png`,fullPage:true});
    results.push({name,baseline:true,attempt:attempts[0]});
    continue;
  }
  const q=page.getByRole("group",{name:"Question picture",exact:true});
  const choice=page.getByRole("group",{name:"Choice 1 picture",exact:true});
  const choice2=page.getByRole("group",{name:"Choice 2 picture",exact:true});
  await q.locator("input[type=file]").setInputFiles(noisy);
  await q.getByText("Picture uploaded.").waitFor();await q.getByRole("img",{name:"Attachment"}).evaluate(el=>el.decode());
  assert(attempts[0].bytes>0&&attempts[0].bytes<=1_400_000);
  await page.screenshot({path:`picture-upload-evidence/after-${name}.png`,fullPage:true});
  await choice.getByLabel("Square crop").check();
  await choice.locator("input[type=file]").setInputFiles(small);
  await choice.getByText("Picture uploaded.").waitFor();
  const imageObject=uploads.get(attempts[1].key);
  assert(imageObject);await choice.getByRole("img",{name:"Attachment"}).evaluate(el=>el.decode());
  const square=await choice.getByRole("img",{name:"Attachment"}).evaluate(async el=>{await el.decode();const c=document.createElement("canvas");c.width=el.naturalWidth;c.height=el.naturalHeight;const x=c.getContext("2d");x.drawImage(el,0,0);return {w:c.width,h:c.height,alpha:[...x.getImageData(0,0,c.width,c.height).data].some((v,i)=>i%4===3&&v<255)};});
  assert.equal(square.w,square.h);assert(square.alpha);
  async function transfer(target,type){
    await target.evaluate((el,{bytes,type})=>{const f=new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],"drop.png",{type:"image/png"}),d=new DataTransfer();d.items.add(f);const event=type==="drop"?new DragEvent("drop",{dataTransfer:d,bubbles:true,cancelable:true}):new ClipboardEvent("paste",{clipboardData:d,bubbles:true,cancelable:true});if(type==="paste"&&!event.clipboardData?.files.length)Object.defineProperty(event,"clipboardData",{value:d});el.dispatchEvent(event);},{bytes:files.small,type});
    await target.getByText("Picture uploaded.").waitFor();
  }
  await transfer(choice2,"drop");
  const rect=await choice2.getByRole("img",{name:"Attachment"}).evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight]});
  assert.deepEqual(rect,[300,180]);
  await choice2.getByRole("button",{name:"Remove",exact:true}).click();
  await transfer(choice2,"paste");
  const count=attempts.length;
  await q.locator("input[type=file]").setInputFiles({name:"invalid.png",mimeType:"image/png",buffer:Buffer.from("not a picture")});
  await q.getByText(/unsupported or damaged/).waitFor();assert.equal(attempts.length,count);
  await q.locator("input[type=file]").setInputFiles({name:"photo.heic",mimeType:"image/heic",buffer:Buffer.from("synthetic")});
  await q.getByText(/HEIC\/HEIF is not supported/).waitFor();assert.equal(attempts.length,count);
  activeFixture.failNext=true;await q.locator("input[type=file]").setInputFiles(small);await q.getByText(/Connection interrupted/).waitFor();
  await q.getByRole("button",{name:"Retry picture"}).click();await q.getByText("Picture uploaded.").waitFor();
  // Delay decoder to deterministically cancel preparation before any storage write.
  await page.evaluate(()=>{const original=window.createImageBitmap;window.createImageBitmap=async(...args)=>{await new Promise(r=>setTimeout(r,700));return original(...args);};});
  const beforeCancel=attempts.length;
  await q.locator("input[type=file]").setInputFiles(small);await page.getByRole("button",{name:"Cancel preparation"}).click();
  await q.getByText(/Upload cancelled/).waitFor();assert.equal(attempts.length,beforeCancel);
  assert.equal(await page.getByPlaceholder("Ask your question…").inputValue(),"Put these events from Noah’s story in the correct order.");
  assert.equal(await page.getByPlaceholder("Choice 1").inputValue(),"Noah builds the ark");
  await page.getByRole("button",{name:"Save & close"}).click();
  await page.getByRole("heading",{name:"Synthetic picture QA"}).waitFor();
  const latest=docs.at(-1).data;
  assert(latest.questions[0].image&&latest.questions[0].options.slice(0,2).every(x=>x.image));assert.equal(latest.questions[0].kind,"Puzzle");
  results.push({name,width,pass:true,attempts,square,rect,saved:true});
  console.log("PASS",name,JSON.stringify(results.at(-1)));
  }finally{await browser.close();}
 }
} finally {await new Promise(r=>server.close(r));await fs.writeFile("picture-upload-evidence/report.json",JSON.stringify(results,null,2));}
