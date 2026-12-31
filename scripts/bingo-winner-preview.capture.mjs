import {chromium} from "playwright";
import fs from "node:fs/promises";
await fs.mkdir("winner-preview",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const start=Date.now();
const ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:"winner-preview",size:{width:1280,height:800}}});
const page=await ctx.newPage(),video=page.video();
try{
 await page.goto("http://127.0.0.1:3579/demo/bingo-winner-preview",{waitUntil:"networkidle"});
 const panel=page.getByRole("region",{name:"Winner highlights"});
 await panel.waitFor({timeout:30000});
 await page.locator('[data-renderer="3d"]').first().waitFor({timeout:45000}).catch(()=>{});
 const elapsed=(Date.now()-start)/1000;
 await fs.writeFile("winner-preview/start-seconds.txt",String(Math.max(0,elapsed-1)));
 const pause=panel.getByRole("button",{name:"Pause"});if(await pause.count())await pause.click();
 for(let i=0;i<5;i++){
  await page.waitForTimeout(4200);
  if(i<4)await panel.getByRole("button",{name:"Next winner"}).click();
 }
 await page.waitForTimeout(1200);
}finally{await ctx.close();await browser.close();}
await fs.copyFile(await video.path(),"winner-preview/raw.webm");
