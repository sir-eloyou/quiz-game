import assert from "node:assert/strict";
import { chromium } from "playwright";

// Run against a local Next server. No production sessions or student data.
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--no-sandbox"],
});
try {
  for (const [width, height] of [[390, 844], [768, 1024], [1440, 800], [1600, 590]]) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(base + "/demo?mode=classic");
    await page.getByRole("button", { name: /Start game/ }).click();
    await page.getByRole("button", { name: /Reveal answers/ }).click();
    const dialog = page.locator("dialog.rank-ceremony[open]");
    await dialog.waitFor({ timeout: 30000 });
    // Force a long result surface so the actual dialog scrolls at every size.
    // The production header, content and CSS remain in use.
    await page.addStyleTag({ content: "dialog.desk.rank-ceremony[open] .focus-normal-board{min-height:220vh;flex:none}" });
    for (const offset of [0, 120, 420]) {
      await dialog.evaluate((el, y) => { el.scrollTop = y; }, offset);
      const rect = await dialog.evaluate(el => {
        const d = el.getBoundingClientRect(), h = el.querySelector(":scope > header").getBoundingClientRect();
        return { top: h.top - d.top, left: h.left - d.left, right: d.right - h.right,
          scroll: el.scrollTop, position: getComputedStyle(el.querySelector(":scope > header")).position };
      });
      assert.equal(rect.position, "sticky");
      assert.ok(Math.abs(rect.top) <= 1 && Math.abs(rect.left) <= 1 && Math.abs(rect.right) <= 1,
        JSON.stringify({ width, offset, ...rect }));
      if (offset) assert.ok(rect.scroll >= offset - 1, "dialog actually scrolled");
    }
    await dialog.getByRole("button", { name: "Return to results" }).click();
    await dialog.waitFor({ state: "hidden" });
    await context.close();
    console.log("Sticky top edge passed", width, height);
  }
  // A finished synthetic Bingo room must reveal the points podium first.
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
  const mock = "http://127.0.0.1:54321";
  const board = ["Maya", "Leo", "Alex"].map((name, i) => ({
    id: "p" + i, name, score: 2400 - 300 * i, previous: 1800 - 200 * i,
    look: { characterId: "fox", color: "red", item: "none" }, answered: true,
  }));
  await context.route("**/*", async route => {
    const request = route.request(), url = request.url();
    if (url.startsWith(mock) && url.includes("/rest/v1/rpc/")) {
      const headers = { "Access-Control-Allow-Origin": base, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, OPTIONS" };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      const data = url.includes("/classroom") ? {
        host: true, mine: null, phase: "finished", idx: 4, total: 5, title: "Synthetic Bingo", left: 0,
        board, paused: false, autoNext: false, presentation: "show",
        bingo: { sharedDraws: true, winners: ["Maya", "Leo"], winnerBonus: 50, draws: 5, teamCount: 0, casual: false },
      } : null;
      return route.fulfill({ status: 200, json: data, headers });
    }
    return url.startsWith(base) || /^(data:|blob:)/.test(url) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  await page.goto(base + "/room/1000001");
  const podium = page.locator("dialog.podium-cinema[open]");
  await podium.waitFor({ timeout: 30000 });
  const winners = page.getByRole("region", { name: "Bingo winners" });
  assert.equal(await winners.count(), 0, "no winners panel during the podium reveal");
  await podium.getByRole("button", { name: "Return to results" }).click();
  await winners.waitFor();
  assert.match(await winners.innerText(), /Maya/);
  assert.match(await winners.innerText(), /Leo/);
  assert.ok(await page.evaluate(() => Boolean(document.querySelector(".podium-reveal")
    .compareDocumentPosition(document.querySelector(".bingo-winners-panel")) & Node.DOCUMENT_POSITION_FOLLOWING)));
  await context.close();
  console.log("Bingo winners follow the points podium");
} finally { await browser.close(); }
