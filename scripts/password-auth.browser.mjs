import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
const BASE="http://127.0.0.1:3000", out="password-auth-preview";
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
async function pageFor(width,height){const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});await c.route("**/*",route=>{const origin=new URL(route.request().url()).origin;return origin===BASE || origin==="http://127.0.0.1:54321"?route.continue():route.abort();});const page=await c.newPage();page.on("pageerror",err=>{throw err;});return {c,page};}
async function visible(page,label){await page.getByText(label,{exact:true}).waitFor();}
async function account(page,email){
 await page.getByRole("button",{name:"Account",exact:true}).click();
 await page.getByRole("dialog").getByText(email,{exact:true}).waitFor();
 await page.getByRole("button",{name:"Close",exact:true}).click();
}
async function snapshot(page,name){await page.screenshot({path:out+"/"+name+".png",fullPage:true});}
async function noOverflow(page){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);}
async function signIn(page,email,password){await page.getByLabel("Email",{exact:true}).fill(email);await page.getByLabel("Password",{exact:true}).fill(password);await Promise.all([page.waitForResponse(r=>r.request().method()==="POST"&&r.url().startsWith(BASE+"/login")),page.getByRole("button",{name:"Sign in",exact:true}).click()]);await page.waitForFunction(()=>!document.querySelector("form .cq-auth-button:disabled"));}
try{
 {
  const {c,page}=await pageFor(390,844);
  await page.goto(BASE+"/");
  await page.getByRole("button",{name:"Open navigation menu"}).click();
  await page.getByRole("link",{name:"Sign in",exact:true}).click();
  await visible(page,"Welcome back");
  for(const query of ["error=access_denied&error_code=otp_expired","type=recovery&token_hash=expired","code=expired","type=unknown&token_hash=invalid"]){
    await page.goto(BASE+"/auth/callback?"+query);
    await page.waitForURL(BASE+"/login?error=link");
    await page.getByRole("alert").filter({hasText:"expired or already used"}).waitFor();
    await noOverflow(page);
  }
  await snapshot(page,"expired-link-390");
  await c.close();
 }
 for(const [w,h] of [[320,640],[390,844],[768,1024],[1366,900]]){
  const {c,page}=await pageFor(w,h);
  await page.goto(BASE+"/login?next=/profile");await visible(page,"Welcome back");await noOverflow(page);
  await page.getByLabel("Email",{exact:true}).fill("existing@example.invalid");
  await page.getByLabel("Password",{exact:true}).fill("ExistingFixture!123");
  await snapshot(page,"signin-"+w);
  const eye=page.getByRole("button",{name:"Show password",exact:true});await eye.click();assert.equal(await page.getByLabel("Password",{exact:true}).getAttribute("type"),"text");await page.getByRole("button",{name:"Hide password",exact:true}).click();
  await page.getByRole("link",{name:"Create account",exact:true}).click();await visible(page,"Start your quest");await noOverflow(page);await snapshot(page,"signup-"+w);
  await c.close();
 }
 {
 const {c,page}=await pageFor(390,844);await page.goto(BASE+"/login?next=/profile");
 await signIn(page,"existing@example.invalid","wrong");
 await page.getByRole("alert").filter({hasText:"Could not sign in"}).waitFor();await snapshot(page,"invalid-390");
 await signIn(page,"missing@example.invalid","wrong");await page.getByRole("alert").filter({hasText:"Could not sign in"}).waitFor();await page.waitForTimeout(300);
 await signIn(page,"existing@example.invalid","ExistingFixture!123");try{await page.waitForURL(BASE+"/profile");}catch(e){console.log("Login navigation failed",new URL(page.url()).pathname,await page.getByRole("alert").allTextContents());await snapshot(page,"login-failure-diagnostic");throw e;}await account(page,"existing@example.invalid");
 await page.goto(BASE+"/profile");await account(page,"existing@example.invalid");await c.close();
 }
 {
 const {c,page}=await pageFor(390,844);await page.goto(BASE+"/login?mode=signup&next=/profile");
 await page.getByLabel("Email",{exact:true}).fill("new@example.invalid");await page.getByLabel("Password",{exact:true}).fill("CreationFixture!123");
 await page.getByLabel("Confirm password",{exact:true}).fill("mismatch");await page.getByRole("button",{name:"Create account",exact:true}).click();await page.getByRole("alert").filter({hasText:"matching passwords"}).waitFor();
 await page.getByLabel("Password",{exact:true}).fill("CreationFixture!123");await page.getByLabel("Confirm password",{exact:true}).fill("CreationFixture!123");
 await page.getByRole("button",{name:"Create account",exact:true}).click();await visible(page,"Check your email");await snapshot(page,"verify-390");
 await page.getByRole("button",{name:"Resend email",exact:true}).click();await page.getByRole("status").waitFor();
 const pending=await pageFor(390,844);
 await pending.page.goto(BASE+"/login");
 await signIn(pending.page,"new@example.invalid","CreationFixture!123");
 await pending.page.getByRole("alert").filter({hasText:"Could not sign in"}).waitFor();
 await pending.c.close();
 const {attempt}=await (await fetch("http://127.0.0.1:54321/fixture/attempt")).json();
 assert.match(attempt,/^[a-f0-9-]{36}$/);
 const second=await c.newPage();
 await second.goto(BASE+"/auth/callback?type=signup&token_hash="+encodeURIComponent("signup|new@example.invalid")+"&next=/profile&attempt="+attempt);
 await page.waitForURL(BASE+"/profile");await account(page,"new@example.invalid");await c.close();
 const fresh=await pageFor(390,844);
 await fresh.page.goto(BASE+"/auth/callback?type=signup&token_hash="+encodeURIComponent("signup|new@example.invalid"));
 await fresh.page.waitForURL(BASE+"/login?error=link");
 await fresh.page.goto(BASE+"/login?next=/profile");
 await signIn(fresh.page,"new@example.invalid","CreationFixture!123");
 await fresh.page.waitForURL(BASE+"/profile");
 await account(fresh.page,"new@example.invalid");
 await fresh.c.close();
 console.log("PASS: unverified rejected, signup confirmation callback, replay denied and fresh sign-in");
 }
 {
 const {c,page}=await pageFor(390,844);await page.goto(BASE+"/login?mode=reset");await page.getByLabel("Email",{exact:true}).fill("missing@example.invalid");
 await page.getByRole("button",{name:"Send reset link"}).click();await page.getByRole("status").filter({hasText:"If an account exists"}).waitFor();await snapshot(page,"reset-390");
 await page.goto(BASE+"/auth/update-password");await visible(page,"Recovery link expired");
 await page.goto(BASE+"/login?mode=reset");await page.getByLabel("Email",{exact:true}).fill("magic@example.invalid");await page.getByRole("button",{name:"Send reset link"}).click();await page.getByRole("status").filter({hasText:"If an account exists"}).waitFor();
 await page.goto(BASE+"/auth/callback?flow=recovery&code="+encodeURIComponent("recovery|magic@example.invalid"));await page.waitForURL(BASE+"/auth/update-password");await visible(page,"Choose a new password");console.log("PASS: verified PKCE recovery");await snapshot(page,"new-password-390");
 await page.getByLabel("New password",{exact:true}).fill("RecoveredFixture!123");await page.getByLabel("Confirm password",{exact:true}).fill("RecoveredFixture!123");await page.getByRole("button",{name:"Update password"}).click();try{await page.waitForURL(BASE+"/login?notice=password-updated");}catch(e){console.log("Recovery update failed",new URL(page.url()).pathname,await page.getByRole("alert").allTextContents());await snapshot(page,"update-failure-diagnostic");throw e;}await visible(page,"Password updated. Sign in with your new password.");await snapshot(page,"updated-390");
 await signIn(page,"magic@example.invalid","RecoveredFixture!123");await page.waitForURL(BASE+"/classroom");await page.goto(BASE+"/profile");await account(page,"magic@example.invalid");await c.close();
 }
 {
 const {c,page}=await pageFor(768,1024);await page.goto(BASE+"/login?next=/profile");await page.getByLabel("Email",{exact:true}).fill("existing@example.invalid");await page.getByRole("button",{name:"Email me a sign-in link"}).click();await visible(page,"Check your email");await snapshot(page,"magic-wait-768");
 await page.goto(BASE+"/auth/callback?type=magiclink&token_hash="+encodeURIComponent("magiclink|existing@example.invalid")+"&next=/profile");await page.waitForURL(BASE+"/profile");await account(page,"existing@example.invalid");
 await page.goto(BASE+"/auth/update-password");await visible(page,"Recovery link expired");await c.close();
 }
 {
 const {c,page}=await pageFor(390,844);
 await page.goto(BASE+"/login?next="+encodeURIComponent("//evil.invalid/steal"));await signIn(page,"existing@example.invalid","ExistingFixture!123");await page.waitForURL(BASE+"/classroom");assert.equal(new URL(page.url()).origin,BASE);await c.close();
 }
 { const {c,page}=await pageFor(390,844); await page.goto(BASE+"/login?next="+encodeURIComponent("/.//evil.invalid/steal")); await signIn(page,"existing@example.invalid","ExistingFixture!123"); await page.waitForURL(BASE+"/classroom"); assert.equal(new URL(page.url()).origin,BASE); await c.close(); }
 console.log("PASS: auth UI at 320,390,768,1366; sign-in failure and persistence, signup verification/resend, passwordless recovery, magic link, unverified recovery rejection, safe redirect.");
}finally{await browser.close();}
