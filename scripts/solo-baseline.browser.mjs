import { chromium } from "playwright";
import { soloPick } from "./scripture-demo-helpers.mjs";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:" + process.env.BINGO_PORT;
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-webgl"] });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.route("**/*", r => r.request().url().startsWith(base + "/") && r.request().method() === "GET" ? r.continue() : r.abort());
  const enter = async path => {
    await p.goto(base + "/demos");
    await p.locator('a[href="'+path+'"]').first().click();
  };
  const prompts = ["Find three states of matter.", "I have rings", "Unscramble the name", "Find four matching"];
  for (const [i, prompt] of prompts.entries()) {
    await enter("/demo/learning-games");
    const menu = p.locator(".game-menu button").nth(i);
    const title = await menu.locator("strong").innerText();
    await menu.click();
    await p.getByText(prompt).first().waitFor();
    console.log(title, await p.getByText(prompt).first().innerText());
  }
  await enter("/demo/local-play");
  const click = name => p.getByRole("button",{name}).first().click();
  await click(/^Classic/);
  await click(/^Start Classic/);
  await soloPick(p,true);
  await click(/Next question/);
  await soloPick(p,true);
  await click(/Finish/);
  await p.getByRole("heading",{name:"Quiz complete!"}).waitFor();
  await p.getByText("Local practice only. No grades submitted.").waitFor();
  assert.deepEqual(errors, []);
  console.log("Classic solo finished after two scripture questions. No page errors.");
} finally { await browser.close(); }
