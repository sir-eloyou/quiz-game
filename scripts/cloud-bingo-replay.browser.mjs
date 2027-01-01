// Isolated synthetic browser proof. The fixture route exists only during this test.
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdir,writeFile,rm} from "node:fs/promises";
import assert from "node:assert/strict";
const route="src/app/cloud-replay-check",port=3217;
let server,browser,created=false;
try{
 await mkdir(route);created=true;
 await writeFile(route+"/page.tsx",`"use client";
 import {BingoWinningReplay} from "@/components/BingoWinningReplay";
 export default function Check(){
  const card=Array.from({length:25},(_,i)=>Math.floor(i%5)*15+Math.floor(i/5)+1);
  return <main style={{padding:12}}><BingoWinningReplay local={[
   {label:"Player 1",hero:"fox",card,marked:card.slice(0,5),coins:50},
   {label:"Player 2",hero:"panda",card,marked:card.slice(0,5),coins:0}
  ]}/></main>
 }`);
 server=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--hostname","127.0.0.1","--port",String(port)],{
  env:{...process.env,NEXT_TELEMETRY_DISABLED:"1",NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_ANON_KEY:"test-only"},
  stdio:"inherit"
 });
 const url="http://127.0.0.1:"+port+"/cloud-replay-check";
 let ready=false;
 for(let i=0;i<90;i++){
  if(server.exitCode!==null)throw Error("Next server exited early");
  try{const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(r.ok){ready=true;break}}catch{}
  await new Promise(r=>setTimeout(r,1000));
 }
 assert(ready,"Next fixture did not start");
 browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 for(const width of [390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:width===390?"no-preference":"reduce"});
  const page=await context.newPage();await page.goto(url,{waitUntil:"networkidle"});
  await page.getByText("Player 1",{exact:true}).waitFor({timeout:30000});
  assert.equal(await page.locator(".bingo-replay-grid span[data-line=true]").count(),5);
  if(width===390)assert.equal(await page.locator(".bingo-replay-paper").evaluate(el=>getComputedStyle(el).animationName),"bingo-paper-flip");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole("button",{name:"Next winner"}).click();
  await page.getByText("Player 2",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Replay card"}).click();
  await page.getByText("Player 2",{exact:true}).waitFor();
  console.log("PASS winning-card replay",width);await context.close();
 }
}finally{
 await browser?.close();server?.kill("SIGTERM");
 if(created)await rm(route,{recursive:true,force:true});
}
