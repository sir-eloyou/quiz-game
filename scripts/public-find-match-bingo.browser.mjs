// Run against a production build with synthetic local Supabase URL 127.0.0.1:54321.
// Browser RPC transport is intercepted, match state and grading run in PGlite.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import { connectionFixture } from "./connection-fixture.mjs";
const base = "http://127.0.0.1:" + (process.env.PORT || 3000);
const out = process.env.PROOF_DIR || "/tmp/public-bingo-proof";
mkdirSync(out, { recursive: true });
const db = await connectionFixture();
const query = async (s, a = []) => (await db.query(s, a)).rows[0].v;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox", "--disable-webgl"],
});
const errors = [],
  pages = [];
try {
  await db.exec("reset role");
  for (const file of [
    "expanded_hero_shop",
    "public_live_activity",
    "public_match_tug_wait",
    "public_account_rewards",
    "public_reward_lifetime_quiz",
    "classroom_bingo",
    "public_find_match_bingo",
  ])
    await db.exec(readFileSync("supabase/review/" + file + ".sql", "utf8"));
  const [owner, quiz, code, short] = Array.from({ length: 4 }, () =>
    crypto.randomUUID(),
  );
  const questions = Array.from({ length: 5 }, (_, i) => ({
    kind: "Type answer",
    text: "Practice " + (i + 1),
    key: ["rain"],
    options: [],
  }));
  await db.query(
    "insert into auth.users(id,email_confirmed_at) values($1,now())",
    [owner],
  );
  await db.query(
    "insert into public.desk_docs(owner,id,kind,data) values($1,$2,'quiz','{}')",
    [owner, quiz],
  );
  for (const id of [code, short])
    await db.query(
      "insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests) values($1,$2,$3,'Practice',$4,'public',true)",
      [
        id,
        owner,
        quiz,
        JSON.stringify(id === code ? questions : questions.slice(1)),
      ],
    );
  await db.exec("set role anon");
  const library = [
    { code: short, title: "Too short", count: 4, access: "public" },
    { code, title: "Scripture practice", count: 5, access: "public" },
    {
      code: crypto.randomUUID(),
      title: "Private",
      count: 5,
      access: "private",
    },
  ];
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const fit = async (p) =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + p.viewportSize().width,
    );
  async function guest(width) {
    const ctx = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    await ctx.addInitScript(() =>
      localStorage.setItem("cq-data-saver-v1", "on"),
    );
    const p = await ctx.newPage();
    pages.push(p);
    p.setDefaultTimeout(40000);
    p.on("pageerror", (e) => errors.push(e.message));
    const observed = [];
    await ctx.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin === base) return route.continue();
      if (
        url.origin !== "http://127.0.0.1:54321" ||
        !url.pathname.startsWith("/rest/v1/rpc/")
      )
        return route.abort();
      const name = url.pathname.split("/").pop(),
        body = req.postDataJSON();
      let json = [];
      try {
        if (name === "quest_access") {
          assert.equal(body.op, "library");
          json = library;
        } else if (name === "quest_bingo_compatible")
          json = await query(
            "select public.quest_bingo_compatible($1::uuid[]) v",
            [body.p_codes],
          );
        else if (["quest_group", "quest_match"].includes(name)) {
          json = await query("select public." + name + "($1,$2::jsonb) v", [
            body.op,
            JSON.stringify(body.args),
          ]);
          if (json.error) throw Error(json.error);
          if (json.phase === "reveal") observed.push(json);
        }
        await route.fulfill({ json });
      } catch (e) {
        errors.push(e.message);
        await route.fulfill({
          status: 400,
          json: { message: "Fixture rejected" },
        });
      }
    });
    return { p, ctx, observed };
  }
  for (const group of [false, true]) {
    const clients = await Promise.all(
      (group ? [320, 1366] : [390, 768]).map(guest),
    );
    await Promise.all(
      clients.map(async ({ p }, i) => {
        const w = p.viewportSize().width;
        await p.goto(base);
        const cards = p.locator(".game-mode-cards");
        await cards.waitFor();
        assert.equal(await cards.locator("svg.game-card-art").count(), 4);
        for (const name of [
          "Classic",
          "Racing",
          "Tug of War",
          "Scripture Bingo",
        ]) {
          const card = cards.getByRole("button", {
            name: new RegExp("^" + name),
          });
          await card.focus();
          await card.press("Enter");
          assert.equal(await card.getAttribute("aria-pressed"), "true");
        }
        await p.locator(".game-quiz-row a").waitFor();
        assert.equal(await p.locator(".game-quiz-row").count(), 1);
        await fit(p);
        await p
          .locator(".game-first")
          .screenshot({ path: out + "/home-" + w + ".png" });
        const search = p.getByPlaceholder("Search public quizzes…");
        await search.fill("missing");
        await p.getByText(/No compatible public quizzes/).waitFor();
        await search.fill("scripture");
        await p.locator(".game-quiz-row a").click();
        await p.waitForURL(base + "/match?mode=bingo&quiz=" + code);
        await p
          .locator(".game-mode-card[aria-pressed=true]")
          .filter({ hasText: "Scripture Bingo" })
          .waitFor();
        await p
          .locator("select option")
          .filter({ hasText: "Scripture practice" })
          .first()
          .waitFor({ state: "attached" });
        await button(p, group ? "Group · 2–50" : "1 vs 1").click();
        await p.getByLabel("Nickname").fill(i ? "Sunny Owl" : "Blue Comet");
        await fit(p);
        assert(
          await cards.locator("button").evaluateAll((els) =>
            els.every((el) => {
              const art = el.querySelector("svg").getBoundingClientRect();
              const label = el.querySelector("b").getBoundingClientRect();
              return art.width > 60 && label.top >= art.bottom - 1;
            }),
          ),
          "art above label at " + w,
        );
        await cards.screenshot({ path: out + "/picker-" + w + ".png" });
        await button(p, group ? "Find group" : "Find opponent").click();
        console.log("PASS selector, compatible public quiz and entry", w);
      }),
    );
    await Promise.all(clients.map(({ p }) => button(p, "I’m ready").click()));
    await Promise.all(
      clients.map(async ({ p }, i) => {
        await p.getByPlaceholder("Your answer").fill(i ? "mist" : "rain");
        await button(p, "Submit answer").click();
        await p.locator(".public-bingo-draw").waitFor();
        assert.equal(await p.locator(".public-bingo-grid span").count(), 50);
        await fit(p);
        await p.locator(".public-bingo-board").screenshot({
          path: out + "/cards-" + p.viewportSize().width + ".png",
        });
      }),
    );
    const [a, b] = clients.map((c) => c.observed[0]);
    assert.notEqual(a.seat, b.seat);
    assert.notDeepEqual(a.bingo.cards, b.bingo.cards);
    assert.deepEqual(a.bingo.drawn, b.bingo.drawn);
    assert.equal(a.bingo.drawn.length, 1);
    assert(a.players[a.seat].score > 0);
    assert.equal(b.players[b.seat].score, 0);
    console.log(
      "PASS",
      group ? "group" : "duel",
      "two guest contexts, distinct cards, same draw, correct-only score",
    );
    await Promise.all(clients.map((c) => c.ctx.close()));
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors.slice(0, 3));
  for (const p of pages.filter((p) => !p.isClosed()))
    console.error(
      new URL(p.url()).pathname,
      (await p.locator("body").innerText()).slice(-430),
    );
  throw e;
} finally {
  await browser.close();
  await db.close();
}
