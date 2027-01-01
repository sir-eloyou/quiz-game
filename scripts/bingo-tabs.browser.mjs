import {showDemoTV} from "./entry-controls.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { scriptureDemoBank } from "../src/lib/scriptureDemo.ts";
const base = "http://127.0.0.1:" + process.env.BINGO_PORT,
  out = process.env.BINGO_OUT;
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--disable-gpu-compositing",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-dev-shm-usage",
  ],
});
const errors = [],
  writes = [];
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 850 },
  reducedMotion: "reduce",
});
ctx.setDefaultTimeout(55000);
ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
await ctx.route("**/*", (r) => {
  const req = r.request(),
    url = req.url();
  if (url.startsWith(base + "/") && ["GET", "HEAD"].includes(req.method()))
    return r.continue();
  if (req.method() === "POST" || url.includes("/rest/v1/"))
    writes.push(new URL(url).pathname);
  return r.abort();
});
await ctx.addInitScript(() => {
  if (!location.href.startsWith("http://127.0.0.1:")) return;
  localStorage.setItem("quiz-round-focus", "off");
  localStorage.setItem(
    "cq-data-saver-v1",
    sessionStorage.getItem("test3d") ? "off" : "on",
  );
  window.framesSeen = [];
  const Real = BroadcastChannel;
  window.BroadcastChannel = class extends Real {
    constructor(name) {
      super(name);
      this.addEventListener("message", (e) => {
        if (e.data?.state || e.data?.players) {
          window.framesSeen.push(e.data);
          if (window.framesSeen.length > 6) window.framesSeen.shift();
        }
      });
    }
  };
});
const btn = (p, name) => p.getByRole("button", { name });
const check3d = async (p) => {
  await p.waitForFunction(
    () =>
      document.querySelectorAll(
        '.podium-cinema[open] [data-renderer="3d"] canvas',
      ).length === 3,
    null,
    { timeout: 90000 },
  );
  assert(
    await p
      .locator(".podium-cinema[open] canvas")
      .evaluateAll((els) =>
        els.every(
          (c) => c.width > 0 && !c.getContext("webgl2").isContextLost(),
        ),
      ),
  );
  console.log("PASS 3 live WebGL2 hero canvases");
};
const snap = async (p, id) => {
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    id + " overflow",
  );
  await p.screenshot({ path: out + "/" + id + ".png" });
};
async function choose(p, right = true) {
  const form = p.locator(".question-response");
  await form.waitFor();
  const title = await form.locator("h2").innerText();
  const q = scriptureDemoBank.find((q) => title.includes(q.prompt));
  assert(q, title);
  await form
    .getByRole("button", {
      name: right
        ? q.answers[0]
        : q.choices.find((c) => !q.answers.includes(c)),
      exact: true,
    })
    .click();
  await btn(p, "Submit answer").click();
  await p
    .getByText(/Answer saved · Locked in/)
    .first()
    .waitFor();
  return q;
}
const cards = (p) => p.locator(".bingo-grid span b").allTextContents();
const scores = (p) =>
  p
    .locator(".bingo-leaders li")
    .evaluateAll((els) =>
      els.map((el) => el.innerText.replace(" (you)", "").replace(/\s+/g, " ")),
    );
async function openTab(host, name) {
  const pending = ctx.waitForEvent("page");
  await btn(host, name).click();
  return await pending;
}
const viewport = (p, width) => p.setViewportSize({ width, height: 850 });
let host, player, tv;
try {
  host = await ctx.newPage();
  await host.goto(base + "/demos");
  await host
    .getByRole("link", {
      name: "Scripture Bingo · Simulated classroom",
      exact: true,
    })
    .click();
  await btn(host, "Open Player tab").waitFor();
  await snap(host, "host");
  player = await openTab(host, "Open Player tab");
  await viewport(player, 390);
  await player.getByText(/Waiting for the host to start/).waitFor();
  await player.locator(".bingo-card").first().scrollIntoViewIfNeeded();
  await snap(player, "cards");
  const fixed = await cards(player);
  assert.equal(fixed.length, 50);
  await showDemoTV(host);
  tv = await openTab(host, "Open demo TV");
  await viewport(tv, 768);
  await tv.locator(".tv-bingo").waitFor();
  assert.equal(await tv.locator(".bingo-card").count(), 0);
  console.log(
    "PASS Demos → Host → linked Player and TV",
    host.url().split("?")[1],
  );
  await btn(host, /Start game/).click();
  let total = 0;
  for (let i = 0; i < 5; i++) {
    await player.locator(".question-response").waitFor();
    await tv.locator(".tv-question-text").waitFor();
    const view = await player.evaluate(() => framesSeen.at(-1));
    assert.equal(view.state.idx, i);
    assert.deepEqual(view.state.q.key, []);
    assert(!view.state.q.note);
    assert.equal(view.state.board[0].score, total);
    if (i === 0) {
      await snap(tv, "tv-question");
      await snap(player, "answer");
      await player.reload();
      await player.locator(".question-response").waitFor();
      assert.deepEqual(await cards(player), fixed);
    }
    const q = await choose(player, i !== 1);
    await tv.getByText(q.prompt, { exact: true }).waitFor();
    if (i === 0) {
      await player.evaluate(() => {
        const { run, state } = framesSeen.at(-1);
        const c = new BroadcastChannel("cq.bingo." + location.hash.slice(1));
        c.postMessage({ run, idx: state.idx, answer: [state.q.options[0].id] });
        c.close();
      });
      await host.reload();
      await btn(host, /Reveal answers/).waitFor();
      await player.reload();
      await player
        .getByText(/Answer saved · Locked in/)
        .first()
        .waitFor();
      await tv.reload();
      await tv.locator(".tv-question-text").waitFor();
    }
    const frame = await tv.evaluate(() => framesSeen.at(-1));
    assert(
      !/"(key|note|options|seat|cards|answers|mine|board|rounds|last)":/.test(
        JSON.stringify(frame),
      ),
    );
    assert.equal(frame.players[0].score, total);
    await btn(host, /Reveal answers/).click();
    await player.waitForFunction(
      (idx) =>
        framesSeen.at(-1)?.state?.phase === "reveal" &&
        framesSeen.at(-1).state.idx === idx,
      i,
    );
    await tv.waitForFunction(
      (idx) =>
        framesSeen.at(-1)?.phase === "reveal" &&
        framesSeen.at(-1).round === idx + 1,
      i,
    );
    const state = await player.evaluate(() => framesSeen.at(-1).state),
      me = state.board[0];
    assert(state.q.key.length);
    assert.equal(me.last.correct, i !== 1);
    total += me.last.points;
    assert.equal(me.score, total);
    assert.equal(state.bingo.seat.drawn.length, i === 0 ? 1 : i);
    assert.equal(
      new Set(state.bingo.seat.drawn).size,
      state.bingo.seat.drawn.length,
    );
    assert.deepEqual(await cards(player), fixed);
    const feed = await tv.evaluate(() => framesSeen.at(-1));
    assert.deepEqual(
      feed.players.map((p) => p.score),
      state.board.map((p) => p.score),
    );
    assert.equal(feed.action.draws, state.bingo.draws);
    assert.equal(state.bingo.winnerBonus, 0);
    assert.deepEqual(await scores(host), await scores(player));
    assert.equal((await scores(host)).length, 30);
    if (i === 2) {
      await snap(tv, "tv-reveal");
      await snap(host, "host-reveal");
    }
    console.log(
      "PASS reveal",
      i + 1,
      "correct",
      me.last.correct,
      "points",
      total,
      "draws",
      state.bingo.seat.drawn.length,
      "30 scores match",
    );
    if (i < 4)
      await btn(host, /Next question/)
        .first()
        .click();
  }
  const top = await tv.evaluate(() =>
    framesSeen
      .at(-1)
      .players.sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((p) => p.name),
  );
  const tvShot = tv
    .locator(".tv-mode-finale")
    .waitFor()
    .then(() =>
      tv.screenshot({ path: out + "/tv-ceremony.png", timeout: 45000 }),
    );
  await btn(host, /Show podium/)
    .first()
    .click();
  await tvShot;
  for (const [name, p] of [
    ["host", host],
    ["player", player],
  ]) {
    await p.locator(".podium-cinema[open]").waitFor();
    const podium = p.locator(".podium-cinema[open]");
    await podium.locator('[data-rank="3"] .podium-player-name').waitFor();
    for (let i = 0; i < 3; i++)
      assert.equal(
        await podium
          .locator('[data-rank="' + (i + 1) + '"] .podium-player-name')
          .textContent(),
        top[i],
      );
    await snap(p, name + "-podium");
  }
  await tv.locator(".tv-mode-finale").waitFor({ state: "hidden" });
  await tv.reload();
  await tv.locator(".tv-bingo").waitFor();
  await snap(tv, "tv-final");
  assert.equal(
    (await tv.evaluate(() => framesSeen.at(-1))).players[0].score,
    total,
  );
  console.log("PASS TV finale, host/player podium, refresh, no reward");
  await player.close();
  await host
    .locator(".podium-cinema[open]")
    .getByRole("button", { name: "Return to results" })
    .click();
  await btn(host, "Stop demo TV").click();
  await tv.getByText(/This TV link is unavailable/).waitFor();
  await tv.close();
  console.log("PASS explicit TV stop");
  await host.evaluate(() => sessionStorage.setItem("test3d", "yes"));
  await host.reload();
  await check3d(host);
  await snap(host, "host-3d");
  await host.close();
  const solo = await ctx.newPage();
  await viewport(solo, 320);
  await solo.goto(base + "/demos");
  await solo
    .getByRole("link", { name: "Play as Student · Scripture Bingo" })
    .click();
  await btn(solo, "Two teams").click();
  await solo.getByText(/Shared card/).waitFor();
  assert.equal((await cards(solo)).length, 25);
  await snap(solo, "team");
  await btn(solo, /Start playing/).click();
  await choose(solo);
  await solo.reload();
  await solo
    .getByText(/Answer saved · Locked in/)
    .first()
    .waitFor();
  if (await btn(solo, "Resume timer").isVisible())
    await btn(solo, "Resume timer").click();
  await solo
    .getByRole("heading", { name: /Correct!/ })
    .waitFor({ timeout: 42000 });
  await snap(solo, "team-reveal");
  console.log("PASS standalone team player, 320, refresh and automatic reveal");
  await solo.close();
  const single = await ctx.newPage();
  await viewport(single, 390);
  await single.goto(base + "/demo?mode=bingo");
  await btn(single, "Two teams").click();
  await btn(single, /Start game/).click();
  await btn(single, /Reveal answers/).waitFor();
  await single.waitForTimeout(4500);
  await btn(single, /Reveal answers/).click();
  await single.locator(".round-review-banner").waitFor();
  await snap(single, "host-team");
  console.log("PASS standalone host teams");
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  console.log("PASS zero writes, no page errors");
} catch (e) {
  for (const page of ctx.pages())
    console.error(
      page.url().split("#")[0],
      (await page.locator("body").innerText()).slice(0, 290),
    );
  console.error({ errors, writes });
  throw e;
} finally {
  await browser.close();
}
