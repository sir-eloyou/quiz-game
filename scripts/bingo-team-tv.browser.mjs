import {showDemoTV} from "./entry-controls.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { scriptureDemoBank } from "../src/lib/scriptureDemo.ts";
const base = "http://127.0.0.1:" + process.env.BINGO_PORT,
  out = process.env.BINGO_OUT;
const shared = process.argv.includes("--shared");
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
    location.pathname === "/watch" ? "off" : "on",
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
  await btn(host, "Two teams").click();
  player = await openTab(host,"Open Player tab");
  await viewport(player,320);
  await player.getByText(/Shared card/).waitFor();
  await showDemoTV(host);
  tv = await openTab(host,"Open demo TV");
  await tv.locator(".tv-bingo").waitFor();
  await btn(host,/Start game/).click();
  if(shared) await tv.evaluate(()=>{localStorage.setItem("cq-data-saver-v1","on");window.dispatchEvent(new Event("cq:data-saver"));});
  for(let i=0;i<5;i++) {
    await choose(player);
    await host.waitForTimeout(shared ? 23200 : 4100);
    await btn(host,/Reveal answers/).click();
    await tv.waitForFunction(i=>framesSeen.at(-1)?.phase==="reveal" && framesSeen.at(-1).round===i+1,i);
    await player.waitForFunction(i=>framesSeen.at(-1)?.state.phase==="reveal" && framesSeen.at(-1).state.idx===i,i);
    const state=await player.evaluate(()=>framesSeen.at(-1).state);
    const feed=await tv.evaluate(()=>framesSeen.at(-1));
    assert.equal(state.bingo.teamCount,2);
    assert.equal(state.bingo.seat.cards.length,1);
    assert.equal(feed.action.draws,state.bingo.draws);
    assert.deepEqual(feed.players.map(p=>p.score),state.board.map(p=>p.score));
    console.log("Team round", i+1, "draws", feed.action.draws, "Player 1", feed.players[0].score);
    if(shared) {
      const hits = state.board.filter(p=>p.team===0 && p.rounds?.[i]?.[0]).length;
      const size = state.board.filter(p=>p.team===0).length;
      if(hits*2>=size) {
        assert.equal(state.bingo.seat.drawn.length,1);
        await player.locator(".bingo-card").first().scrollIntoViewIfNeeded();
        await snap(player,"shared-draw");
        console.log("PASS team 1 shared draw",hits,"correct out of",size);
        assert.deepEqual(writes,[]);
        assert.deepEqual(errors,[]);
        break;
      }
      assert.equal(state.bingo.seat.drawn.length,0);
      assert(i<4);
    } else if(i===0) {
      await tv.locator('canvas[data-ready=true]').first().waitFor();
      await snap(tv,"tv-live-3d");
    }
    if(i<4)await btn(host,/Next question/).first().click();
  }
  if(!shared){
  await btn(host,/Show podium/).first().click();
  await tv.waitForFunction(()=>document.querySelectorAll('.tv-mode-finale canvas[data-ready=true]').length>=3,null,{timeout:12000});
  await snap(tv,"tv-winners-3d");
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
  console.log("PASS three ready TV podium surfaces, no writes or page errors");
  }
} finally { await browser.close(); }
