import { mkdir } from "node:fs/promises";
await mkdir("spectator-review-evidence", { recursive: true });
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.QUIZ_TEST_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.QUIZ_TEST_BROWSER || "/tmp/chromium",
  args: ["--no-sandbox", "--disable-webgl"],
});
let submitted;
try {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [1366, 768],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    await ctx.route("**/*", async (r) => {
      const req = r.request(),
        u = req.url();
      if (u.startsWith("http://127.0.0.1:54321/rest/v1/rpc/")) {
        const headers = {
          "Access-Control-Allow-Origin": base,
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        };
        if (req.method() === "OPTIONS")
          return r.fulfill({ status: 204, headers });
        const data = req.postDataJSON();
        if (u.endsWith("quest_access"))
          return r.fulfill({
            status: 200,
            headers,
            json: [
              {
                code: "11111111-1111-4111-8111-111111111111",
                title: "Synthetic Bible Trivia",
                access: "public",
                count: 5,
              },
            ],
          });
        if (data.op === "find") submitted = data.args;
        return r.fulfill({
          status: 200,
          headers,
          json: {
            phase: "waiting",
            players: [
              {
                name: "Bright Willow",
                hero: "nt-peter",
                score: 0,
                ready: false,
              },
            ],
            seat: 0,
            title: "Synthetic Bible Trivia",
            mode: "classic",
            code: "11111111-1111-4111-8111-111111111111",
            round: 0,
            total: 5,
            left: 90000,
            submitted: false,
          },
        });
      }
      return u.startsWith(base) || /^(blob|data):/.test(u)
        ? r.continue()
        : r.abort();
    });
    const p = await ctx.newPage();
    await p.goto(base + "/match");
    await p.getByRole("button", { name: "1 vs 1" }).click();
    await p
      .getByRole("button", { name: "Choose Hero · Random", exact: true })
      .waitFor();
    await p
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Bright Willow");
    await p
      .getByRole("button", { name: "Choose Hero · Random", exact: true })
      .click();
    const roster=new Set();
    for(const category of ["Classic","Old Testament","Book of Mormon","New Testament"]){
      await p.getByRole("group",{name:"Hero categories"}).getByRole("button",{name:category,exact:true}).click();
      for(const label of await p.getByRole("button",{name:/^Character /}).evaluateAll(els=>els.map(e=>e.getAttribute("aria-label"))))roster.add(label);
    }
    assert.equal(roster.size,52);
    await p.getByRole("button", { name: /New Testament/ }).click();
    await p.getByRole("button", { name: /Character Peter/ }).click();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p.screenshot({
      path: `spectator-review-evidence/guest-hero-gallery-${width}.png`,
      fullPage: true,
    });
    await p.getByRole("button", { name: "Use Peter", exact: true }).click();
    await p.screenshot({
      path: `spectator-review-evidence/guest-profile-${width}.png`,
      fullPage: true,
    });
    await p.getByRole("button", { name: "Find opponent", exact: true }).click();
    await p.getByText("Bright Willow · You", { exact: true }).waitFor();
    assert.equal(submitted.nickname, "Bright Willow");
    assert.equal(submitted.hero, "nt-peter");
    await p.reload();
    await p.getByText("Bright Willow · You", { exact: true }).waitFor();
    console.log(
      "PASS actual guest match form, gallery, selected hero, reconnect",
      width,
    );
    await ctx.close();
  }
} finally {
  await browser.close();
}
