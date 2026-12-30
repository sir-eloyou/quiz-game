// Loopback only. Simulate replies lost after the server accepted each write.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:" + Number(process.env.MATCH_TEST_PORT || 3156);
const browser = await chromium.launch({
  executablePath: process.env.QUIZ_TEST_BROWSER,
  args: ["--disable-webgl", "--no-sandbox"],
});
async function run(i) {
  const group = i % 2 === 0;
  const page = await browser.newPage({
    viewport: { width: [320, 390, 768, 1366, 390, 320][i], height: 800 },
  });
  page.setDefaultTimeout(45000);
  const writes = [],
    tokens = new Set();
  let phase = "ready",
    submitted = false,
    reads = 0;
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (!url.pathname.startsWith("/rest/v1/rpc/")) return route.continue();
    const { op, args } = req.postDataJSON();
    if (url.pathname.endsWith("/quest_live_activity")) {
      assert.equal(op, "pulse");
      assert.equal(args.kind, group ? "group" : "duel");
      assert(tokens.has(args.token));
      return route.fulfill({json:{ok:true}});
    }
    if (op === "library")
      return route.fulfill({
        json: [{ code: "TEST", title: "Fixture", count: 2, access: "public" }],
      });
    assert(url.pathname.endsWith(group ? "/quest_group" : "/quest_match"));
    tokens.add(args.token);
    if (op !== "state") writes.push(op);
    if (op === "state" && ++reads === 1 && i === 0)
      return route.fulfill({
        json: { error: "Too many requests. Try again in a minute." },
      });
    if (op === "find" || (op === "state" && reads === 1))
      return route.abort("failed");
    if (op === "ready") phase = "open";
    if (op === "answer") {
      submitted = true;
      return route.abort("failed");
    }
    return route.fulfill({
      json: {
        phase,
        submitted,
        left: 18000,
        code: "TEST",
        mode: "classic",
        seat: 0,
        title: "Fixture",
        round: 0,
        total: 2,
        players: [
          {
            hero: "fox",
            score: 0,
            name: "Blue Comet",
            ready: phase === "open",
          },
        ],
        question: {
          kind: "Multiple choice",
          text: "Synthetic test",
          seconds: 30,
          options: [
            { id: "a", text: "Alpha" },
            { id: "b", text: "Beta" },
          ],
        },
      },
    });
  });
  await page.goto(base + "/match", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  if (!group) await page.getByText("1 vs 1", { exact: true }).click();
  await page
    .getByText(group ? "Find group" : "Find opponent", { exact: true })
    .click();
  if (i === 0) {
    await page.getByText(/Busy network/).waitFor();
    await page.waitForTimeout(1600);
    assert.equal(reads, 1);
    await page.getByText("Retry", { exact: true }).click();
  }
  await page.getByText("I’m ready", { exact: true }).click();
  await page.getByText("Alpha", { exact: true }).click();
  await page.getByText("Submit answer", { exact: true }).click();
  await page.getByText(/Answer locked/).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText(/Answer locked/).waitFor();
  assert.deepEqual(writes, ["find", "ready", "answer"]);
  assert.equal(tokens.size, 1);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log("PASS", i, group ? "group" : "duel", page.viewportSize().width);
  await page.close();
}
try {
  const results = [];
  const batch=process.env.MATCH_SERIAL==="1"?1:6;
  for(let i=0;i<6;i+=batch)
    results.push(...await Promise.allSettled(Array.from({length:batch},(_,j)=>run(i+j))));
  for (const r of results) if (r.status === "rejected") console.error(r.reason);
  assert(results.every((r) => r.status === "fulfilled"));
} finally {
  await browser.close();
}
