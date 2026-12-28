// REVIEW-ONLY visual concepts. No product source is edited or deployed.
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import {chromium} from "playwright";
const out="hero-shortcut-concepts",base="http://127.0.0.1:3000";
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
try{
 for(const [width,height] of [[390,844],[768,1024],[1366,768]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const page=await ctx.newPage();
  for(const choice of ["current","A-outside-card","B-inside-card"]){
   await page.goto(base);await page.locator(".arena").waitFor();await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(1500);
   if(choice!=="current"){
    // This is temporary DOM composition of the real page for design review.
    // The concept does not modify the Arena component or its production routes.
    await page.evaluate(choice=>{
     const arena=document.querySelector(".arena"),actions=arena.querySelector(".actions"),links=arena.querySelector(".quest-home-links");actions.remove();
     links.classList.add("concept-quick");links.setAttribute("data-concept",choice);
     const icons=['<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 14.7 8.5l6 .9-4.4 4.3 1 6.1-5.3-2.9-5.3 2.9 1-6.1L3.3 9.4l6-.9Z"/></svg>','<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16M7 15v-3m5 3V8m5 7V4"/></svg>'];
     [...links.querySelectorAll("a")].forEach((a,i)=>{a.innerHTML=icons[i]+"<span>"+(i?"My progress":"Explore Heroes")+"</span>"});
     if(choice==="A-outside-card")arena.after(links);else arena.append(links);
     const css=document.createElement("style");css.textContent=`
       body .arena .pitch{padding-bottom:20px}
       body .quest-home-links.concept-quick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;justify-content:stretch;box-sizing:border-box}
       body .quest-home-links.concept-quick a{display:flex;align-items:center;justify-content:center;gap:8px;min-width:0;min-height:44px;padding:9px 8px;white-space:nowrap;border:1px solid #72909a77;border-radius:12px;color:#e2f6ed;background:#172940b0;font-size:14px;font-weight:800}
       body .quest-home-links.concept-quick a svg{color:#72e7cb;flex:none}
       body .quest-home-links.concept-quick[data-concept="A-outside-card"]{margin:12px auto 0;max-width:640px;padding:8px;background:#263047;border:1px solid #43506b;border-radius:16px}
       body .quest-home-links.concept-quick[data-concept="B-inside-card"]{grid-column:1/-1;width:100%;max-width:580px;margin:0 auto;padding:0 18px 16px}
       @media(max-width:740px){body .arena .pitch{padding-bottom:0}body .quest-home-links.concept-quick[data-concept="B-inside-card"]{padding:0 14px 14px}}
       @media(max-width:380px){body .quest-home-links.concept-quick a{font-size:13px;gap:5px}}
     `;document.head.append(css);
    },choice);
    assert.equal(await page.locator(".arena .actions").count(),0);
    assert.equal(await page.locator(".quest-home-links.concept-quick a[href='/heroes']").count(),1);
    assert.equal(await page.locator(".quest-home-links.concept-quick a[href='/student']").count(),1);
   }
   const bound=await page.evaluate(()=>{const arena=document.querySelector(".arena"),bar=document.querySelector(".quest-home-links.concept-quick");return Math.ceil(Math.max(arena.getBoundingClientRect().bottom,bar?.getBoundingClientRect().bottom||0)+12);});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),choice+" overflow");
   await page.screenshot({path:out+"/"+width+"-"+choice+".png",clip:{x:0,y:0,width,height:Math.max(height,bound)}});
   console.log("CONCEPT",width,choice,bound);
  }
  await ctx.close();
 }
}finally{await browser.close()}
