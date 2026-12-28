import { matchSchema } from "./room-tv.test.mjs";
import assert from "node:assert/strict";
import { fixture } from "./quest-fixture.mjs";
const { db, as, sql, share, owner, reviewer, run, id } = await fixture();
await db.exec("reset role");
await db.exec(sql("20261231120000_quest_matches"));
await matchSchema(db, sql);
await as(owner);
const code = await share("pending");
await as(reviewer);
await run("approve", { code });
await as();
const [a, b] = [crypto.randomUUID(), crypto.randomUUID()];
const query = async (stmt, ...args) =>
  (await db.query("select public." + stmt + " as value", args)).rows[0].value;
const play = (token, op, params = {}) =>
  query("quest_group($1,$2)", op, JSON.stringify({ token, ...params }));
const link = (token, on = true) => query("quest_group_link($1,$2)", token, on);
const watch = (t) => query("quest_group_watch($1)", t);
const join = { code, mode: "classic", hero: "fox", nickname: "Blue Comet" };
assert(
  (
    await play(crypto.randomUUID(), "find", {
      ...join,
      nickname: "name@example.com",
    })
  ).error,
);
const keys = Array.from({ length: 50 }, () => crypto.randomUUID());
for (const [i, k] of keys.entries()) {
  const state = await play(k, "find", {
    ...join,
    nickname: i % 2 ? "Bright Willow" : "bright willow",
    hero: "nt-peter",
  });
  assert.equal(state.players.length, i + 1);
  assert.equal(state.players[i].hero, "nt-peter");
  assert(!JSON.stringify(state).includes(keys[0]));
}
const ticket = await link(keys[0]);
assert.equal((await play(a, "find", join)).players.length, 1);
assert.equal(
  (await play(b, "find", { ...join, mode: "racing" })).players.length,
  1,
);
await play(a, "leave");
assert.equal(
  new Set((await watch(ticket)).players.map((p) => p.name.toLowerCase())).size,
  50,
);
for (const k of keys) await play(k, "ready");
assert.equal((await watch(ticket)).phase, "countdown");
const pass = async () => {
  await db.exec(
    "reset role;update quest_private.lobbies set deadline=now()-interval '1 second'",
  );
  await as();
};
await pass();
assert.equal((await play(b, "state")).phase, "cancelled");
for (const [i, k] of keys.entries()) {
  const result = await play(k, "answer", {
    round: 0,
    answer: [i < 25 ? "rain" : "sun"],
  });
  if (!i) {
    const state = await watch(ticket);
    assert.equal((await watch(ticket)).prompt, undefined);
    assert.equal(
      await query("quest_group_link_display($1,true,true)", keys[0]),
      ticket,
    );
    const opted = await watch(ticket);
    assert.equal(opted.prompt, "What falls from clouds?");
    assert(!/secret|rain|answer|key/i.test(JSON.stringify(opted)));
    await query("quest_group_link_display($1,true,false)", keys[0]);
    assert.equal((await watch(ticket)).prompt, undefined);
    console.log("PASS groups current text opt-in and opt-out, no answers");
    assert.equal(state.players[0].score, 0);
    assert(!JSON.stringify(state).includes("rain"));
    assert(!JSON.stringify(state).includes(k));
    assert.equal(
      (await play(k, "answer", { round: 0, answer: ["wrong"] })).submitted,
      true,
    );
  }
}
const reveal = await watch(ticket);
assert.equal(reveal.phase, "reveal");
assert.equal(reveal.players.filter((p) => p.score > 0).length, 25);
await pass();
assert.equal((await play(keys[0], "state")).phase, "finished");
assert.deepEqual((await watch(ticket)).players, reveal.players);
await link(keys[0], false);
assert.equal(await watch(ticket), null);
const trio = [a, crypto.randomUUID(), crypto.randomUUID()];
for (const k of trio) await play(k, "find", join);
await play(trio[1], "ready");
await play(trio[2], "ready");
const pending = await link(trio[1]);
await pass();
assert.equal((await watch(pending)).phase, "ready");
assert.equal((await play(a, "state")).phase, "cancelled");
assert.equal((await play(trio[1], "state")).seat, 0);
assert.equal((await play(trio[2], "state")).players.length, 2);
console.log(
  "PASS group size, 51st overflow, aliases, modes, minimum, no-show exclusion, ready seats, countdown, 50 submissions, duplicate, delayed scores, TV privacy and revocation",
);
await play(trio[1], "leave");
assert.equal(await watch(pending), null);
assert.equal((await play(trio[1], "state")).phase, "expired");
assert.equal((await play(trio[2], "state")).phase, "countdown");
console.log(
  "PASS TV lobby transition, individual exit and credential invalidation",
);
await db.close();
