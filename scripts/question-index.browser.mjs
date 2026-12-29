import { chromium } from "playwright";
import fs from "node:fs/promises";
import server, { cookieValue, setEditorQuestions } from "./responsive-review-fixture.mjs";

const base = "http://127.0.0.1:3000", mock = "http://127.0.0.1:54321";
const kinds = ["Multiple choice", "Multiple select", "True / false", "Type answer"];
const questions = Array.from({ length: 15 }, (_, index) => ({
  kind: kinds[index % kinds.length],
  text: index === 14 ? "A".repeat(250) :
    "Question " + (index + 1) + ": Which statement explains the relationship between the evidence and the conclusion? " +
    "Consider each detail before choosing the most appropriate response.",
  note: "Synthetic regression fixture only.",
  difficulty: "Medium", seconds: 30, points: 1000,
  options: index % 4 === 3 ? [] : [
    { id: "a", text: "First option", match: "" },
    { id: "b", text: "Second option", match: "" },
    { id: "c", text: "Third option", match: "" },
    { id: "d", text: "Fourth option", match: "" },
  ],
  key: index % 4 === 3 ? ["Answer"] : index % 4 === 1 ? ["a", "b"] : ["a"],
}));
setEditorQuestions(questions);
const out = "question-index-review";
await fs.mkdir(out, { recursive: true });
await new Promise(resolve => server.listen(54321, "127.0.0.1", resolve));
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}), args:["--no-sandbox"] });
const assert = (okay, message) => { if (!okay) throw new Error(message); };
try {
  for (const [width, height, enlarged] of [[320,740],[360,800],[390,844],[768,1024],[1024,768],[1440,900],[390,844,true]]) {
    const label = width + (enlarged ? "-large" : "");
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
    await context.route("**/*", route => /^(data:|blob:)/.test(route.request().url()) || route.request().url().startsWith(base) || route.request().url().startsWith(mock) ? route.continue() : route.abort());
    await context.addCookies([{ name:"sb-127-auth-token", value:cookieValue, url:base }]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "/classroom", {waitUntil:"domcontentloaded"});
    if (enlarged) await page.addStyleTag({ content:"html{font-size:125%}" });
    const card = page.locator("article").filter({has:page.getByRole("heading",{name:"Synthetic science review",exact:true})});
    await card.getByRole("button", {name:"Edit", exact:true}).click();
    const index = page.getByRole("complementary", {name:"Quiz questions"});
    const items = index.locator(".question-index-card");
    await items.first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert(await items.count() === 15, "All 15 cards must render");
    assert(await items.first().getAttribute("aria-pressed") === "true", "Initial selection lost");
    const metrics = await index.evaluate(el => {
      const list = el.querySelector(".question-index-list");
      const rows = [...el.querySelectorAll(".question-index-card")].map(button => {
        const b = button.getBoundingClientRect(), t = button.querySelector(".question-index-kind").getBoundingClientRect(), q = button.querySelector(".question-index-text").getBoundingClientRect();
        return { top:b.top,bottom:b.bottom,left:b.left,right:b.right,height:b.height,titleTop:t.top,titleBottom:t.bottom,textTop:q.top,textBottom:q.bottom,textRight:q.right,titleRight:t.right };
      });
      const add = el.querySelector(".question-index-add").getBoundingClientRect(), l = list.getBoundingClientRect();
      return { rows, list:{height:l.height,scrollHeight:list.scrollHeight,clientWidth:list.clientWidth,scrollWidth:list.scrollWidth,bottom:l.bottom}, add:{top:add.top,height:add.height}, viewport:{width:innerWidth,scrollWidth:document.documentElement.scrollWidth} };
    });
    const { rows, list, add, viewport } = metrics;
    assert(viewport.scrollWidth <= width + 1, label+": page overflow");
    assert(list.scrollWidth <= list.clientWidth + 1, label+": horizontal question list overflow");
    assert(list.scrollHeight > list.height, label+": long list must be scrollable");
    assert(add.top >= list.bottom && add.height >= 44, label+": Add question must remain outside list");
    rows.forEach((row, j) => {
      assert(row.height >= 44 && row.left >= 0 && row.right <= width+1, label+": card clipped or too small "+j);
      assert(row.titleTop >= row.top && row.titleBottom <= row.textTop+1 && row.textBottom <= row.bottom+1, label+": overlapping card contents "+j);
      assert(row.textRight <= row.right+1 && row.titleRight <= row.right+1, label+": text outside card "+j);
      if (j) assert(row.top >= rows[j-1].bottom+1, label+": adjacent cards overlap "+j);
    });
    assert((await items.last().textContent()).includes(questions[14].text), "No hard truncation of accessible question text");
    await items.nth(5).click();
    assert(await items.nth(5).getAttribute("aria-pressed") === "true", "Selection failed");
    assert(await items.first().getAttribute("aria-pressed") === "false", "Previous selection still active");
    assert(await page.getByPlaceholder("Ask your question…").inputValue() === questions[5].text, "Wrong editor question opened");
    await items.first().focus();
    await page.keyboard.press("Enter");
    assert(await items.first().getAttribute("aria-pressed") === "true", "Keyboard selection failed");
    await index.evaluate(el => el.querySelector(".question-index-list").scrollTop = 0);
    await index.screenshot({path:out+"/"+label+".png"});
    await items.last().click();
    assert(await page.getByPlaceholder("Ask your question…").inputValue() === questions[14].text, "Last question inaccessible");
    assert(!errors.length, label+": page errors: "+errors.join(", "));
    console.log(JSON.stringify({ width, enlarged:!!enlarged, cards:rows.length, minHeight:Math.min(...rows.map(r=>r.height)), overflow:false, overlap:false, selected:true, keyboard:true, addVisible:true }));
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
