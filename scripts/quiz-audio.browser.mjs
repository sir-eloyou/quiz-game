import {soloPick} from "./scripture-demo-helpers.mjs";
// Start a local production build on port 3000. Only the synthetic demos are used.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const base = "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
  args: ["--disable-webgl"],
});
const errors = [];
async function open(route, width) {
  const page = await browser.newPage({ viewport: { width, height: 850 } });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) =>
    route.request().url().startsWith(base) ||
    /^(blob|data):/.test(route.request().url())
      ? route.continue()
      : route.abort(),
  );
  // Observe decoded audio actually started by Web Audio, not just network preloads.
  await page.addInitScript(() => {
    const clips = new WeakMap();
    window.events = [];
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const data = await read.call(this);
      const name = this.url.match(/\/audio\/([^/]+)\.mp3/)?.[1];
      if (name) clips.set(data, name);
      return data;
    };
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function (data, ...rest) {
      const sound = await decode.call(this, data, ...rest);
      clips.set(sound, clips.get(data));
      return sound;
    };
    for (const event of ["start", "stop"]) {
      const action = AudioBufferSourceNode.prototype[event];
      AudioBufferSourceNode.prototype[event] = function (...args) {
        const result = action.apply(this, args);
        window.events.push([
          event,
          clips.get(this.buffer),
          this.context.currentTime,
          this.loop,
        ]);
        return result;
      };
    }
  });
  await page.goto(base + route);
  return page;
}
const click = (scope, name) =>
  scope.getByRole("button", { name }).first().click();
const wait = (page, name, event = "start") =>
  page.waitForFunction(
    ([name, event]) =>
      window.events.some(([action, clip]) => action === event && clip === name),
    [name, event],
    { timeout: 12000 },
  );
const starts = (page) =>
  page.evaluate(() =>
    window.events
      .filter(([action]) => action === "start")
      .map(([, clip]) => clip),
  );
try {
  const solo = await open("/demo/local-play", 390);
  await click(solo, "Start Classic");
  await wait(solo, "start");
  await soloPick(solo,true);
  await wait(solo, "correct");
  await click(solo, "Next question");
  await soloPick(solo,false);
  await wait(solo, "wrong");
  await click(solo, /^Finish/);
  await wait(solo, "finish");
  assert.deepEqual(await starts(solo), [
    "start",
    "correct",
    "start",
    "wrong",
    "finish",
  ]);
  await solo.close();

  const tug = await open("/demo/local-play", 390);
  await click(tug, /^Tug of War/);
  await click(tug, "Start Tug of War");
  await wait(tug, "start");
  await soloPick(tug,true);
  await click(tug, "Pass to Tide");
  await click(tug, "Ready");
  await soloPick(tug,false);
  await wait(tug, "wrong");
  assert.deepEqual(
    await starts(tug),
    ["start", "start", "wrong"],
    "first team's result stays secret",
  );
  await tug.close();

  const page = await open("/demo?mode=classic&presentation=show", 1280);
  await click(page, "Game Show");
  await click(page, "Music off");
  await wait(page, "loop");
  await click(page, "Automatic round focus on");
  await click(page, "Start game");
  await page.getByRole("button", { name: "Pause" }).waitFor();
  await wait(page, "start");
  await click(page, "Pause");
  await click(page, "Resume");
  for (let i = 0; i < 5; i++) {
    if (i === 4) {
      await page.getByRole("button", {name: "Pause"}).waitFor();
      await click(page, "Automatic round focus off");
      await wait(page, "tick");
    }
    await click(page, "Reveal answers");
    if (i < 4) {
      // The demo now exposes the same Auto Next Questions header control as
      // hosted rooms. Match the actual stage action, never the header menu.
      await page.locator(".stage-tools").getByRole("button", {name: /^Next question/}).click();
      await page.getByRole("button", {name: /^Reveal answers/}).waitFor();
      assert.match(await page.locator(".desk").innerText(), new RegExp((i + 2) + " / 5"));
    }
  }
  const board = page.locator(".rank-ceremony[open]");
  // Any supported randomized format has an answer explanation after suspense.
  await page.locator(".show-recap[open] .show-note").waitFor();
  await click(page.locator(".show-recap"), "Show leaderboard");
  await board.waitFor();
  await wait(page, "board");
  await board.locator(".rank-signal").waitFor();
  await wait(page, "rise");
  await click(board, "Return to results");
  await click(page, "Show podium");
  const cinema = page.locator(".podium-cinema[open]");
  await wait(page, "roll");
  await wait(page, "place");
  assert.ok(!(await starts(page)).includes("champion"));
  await click(cinema, "Skip reveal");
  await wait(page, "roll", "stop");
  for (const sound of ["victory", "champion", "stadium-applause"])
    await wait(page, sound);
  const finale = await page.evaluate(() =>
    window.events.filter(
      ([event, name]) =>
        event === "start" &&
        ["victory", "champion", "stadium-applause"].includes(name),
    ),
  );
  assert.equal(finale.length, 3);
  assert.ok(
    finale.every(
      ([, , time, loop]) => !loop && Math.abs(time - finale[0][2]) < 0.1,
    ),
  );
  await click(cinema, "Replay applause");
  await wait(page, "champion", "stop");
  await click(cinema, "Effects on");
  assert.ok(
    await cinema.getByRole("button", { name: /applause/ }).isDisabled(),
  );
  await click(cinema, "Music on");
  await wait(page, "victory", "stop");
  await click(cinema, "Return to results");
  const previous = await starts(page);
  await page.locator(".show-awards").waitFor();
  await click(page, "Replay podium");
  await click(cinema, "Skip reveal");
  await click(cinema, "Return to results");
  assert.deepEqual(
    await starts(page),
    previous,
    "both preferences remain muted across replay",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS audio cues, private answers, leaderboard, synchronized finish, skip, replay and independent mute",
  );
} finally {
  await browser.close();
}
