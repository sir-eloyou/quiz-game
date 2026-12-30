// Use a local app built with loopback-only Supabase settings.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://127.0.0.1:" + Number(process.env.JOIN_TEST_PORT || 3000);
const browser = await chromium.launch({
  executablePath: process.env.QUIZ_TEST_BROWSER,
  args: ["--disable-webgl", "--no-sandbox"],
});
try {
  for (const mode of [
    "resume",
    "expired",
    "other",
    "finished",
    "denied",
    "forget",
    "fresh",
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: mode === "resume" ? 320 : 768, height: 900 },
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    page.setDefaultNavigationTimeout(120000);
    page.setDefaultTimeout(60000);
    const calls = [];
    await page.route("**/*", async (r) => {
      const req = r.request(),
        u = new URL(req.url());
      if (u.origin === base || u.protocol === "blob:" || u.protocol === "data:")
        return r.continue();
      if (u.hostname !== "127.0.0.1" || u.pathname !== "/rest/v1/rpc/classroom")
        return r.abort();
      const headers = {
        "Access-Control-Allow-Origin": base,
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "POST,OPTIONS",
      };
      if (req.method() === "OPTIONS")
        return r.fulfill({ headers, status: 204 });
      const { op, args } = req.postDataJSON();
      calls.push(op);
      if (op === "join") {
        await new Promise((done) => setTimeout(done, 250));
        return r.fulfill({ headers, json: { error: "Synthetic denial" } });
      }
      if (op === "room_kind") return r.fulfill({ headers, json: "class" });
      assert.equal(op, "state");
      assert.equal(args.token, "fixture-seat");
      assert.equal(args.code, "1234567");
      const state = {
        phase: mode === "finished" ? "finished" : "lobby",
        mine: "fixture",
        title: "Demo room",
        idx: -1,
        total: 2,
        left: 0,
        board: [
          {
            id: "fixture",
            name: "Sample",
            score: 0,
            look: { characterId: "fox", color: "blue", item: "none" },
          },
        ],
      };
      return r.fulfill({
        headers,
        json: mode === "denied" ? { error: "Rejoin using your PIN" } : state,
      });
    });
    await page.addInitScript((m) => {
      if (m === "fresh" || location.pathname !== "/join") return;
      sessionStorage.setItem(
        "quiz.active-room.v1",
        JSON.stringify({
          value: "1234567",
          expires: Date.now() + (m === "expired" ? -1000 : 60000),
        }),
      );
      sessionStorage.setItem(
        "quiz.seat-owner:1234567",
        m === "other" ? "another-user" : "guest",
      );
      sessionStorage.setItem("seat:1234567", "fixture-seat");
    }, mode);
    await page.goto(base + "/join?code=1234567", {
      waitUntil: "domcontentloaded",
    });
    const resume = page.getByRole("link", { name: /Continue playing/ });
    await page.waitForFunction(() =>
      document.querySelector('input[placeholder="K7F3QX"]'),
    );
    await page.locator("form.join-fields button[type=submit]:enabled, form.join-fields button.primary:enabled").first().waitFor();
    await page.getByLabel("Student ID").waitFor();
    assert(calls.includes("room_kind"));
    if (mode === "resume" || mode === "forget") {
      await resume.waitFor();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      if (mode === "resume") {
        await page.getByPlaceholder("K7F3QX").fill("7654321");
        await resume.waitFor({ state: "detached" });
        await page.getByPlaceholder("K7F3QX").fill("1234567");
        await resume.waitFor();
        if (process.env.JOIN_SCREENSHOT)
          await page.screenshot({ path: process.env.JOIN_SCREENSHOT });
        await resume.click();
        await page.waitForURL(base + "/room/1234567?student=1");
        await page.getByText("Demo room", { exact: true }).first().waitFor();
      } else {
        await page.getByRole("button", { name: "Forget seat" }).click();
        assert.equal(
          await page.evaluate(() => sessionStorage.getItem("seat:1234567")),
          null,
        );
      }
    } else {
      await page.waitForTimeout(350);
      assert.equal(await resume.count(), 0);
      assert.equal(
        calls.includes("state"),
        ["finished", "denied"].includes(mode),
      );
      if (mode === "fresh") {
        await page.getByPlaceholder("Your name").fill("Sample");
        await page.getByLabel("Student ID").fill("001");
        await page.getByLabel("Class PIN").fill("1234");
        await page.locator("form.join-fields").evaluate((f) => {
          f.requestSubmit();
          f.requestSubmit();
        });
        await page.getByText("Synthetic denial").waitFor();
      }
    }
    assert.equal(
      calls.filter((x) => x === "join").length,
      mode === "fresh" ? 1 : 0,
    );
    console.log("PASS", mode, calls.join(","));
    await ctx.close();
  }
} finally {
  await browser.close();
}
