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
  query("quest_match($1,$2)", op, JSON.stringify({ token, ...params }));
const link = (token, on = true) => query("quest_tv_link($1,$2)", token, on);
const watch = (t) => query("quest_watch($1)", t);
const join = { code, mode: "classic", hero: "fox", nickname: "Blue Comet" };
await play(a, "find", join);
const ticket = await link(a);
assert(ticket && ticket !== a);
assert.equal(await link(a), ticket);
assert.equal(await link(ticket), null);
assert.equal(await watch(a), null);
assert.equal((await play(ticket, "ready")).phase, "expired");
await assert.rejects(db.query("select * from quest_private.broadcasts"));
await as(owner);
assert.equal(await link(a), null);
await as();
await play(b, "find", join);
const other = await link(b);
assert.notEqual(other, ticket);
await play(a, "ready");
await play(b, "ready");
await db.exec(
  "reset role;update quest_private.matches set deadline=now()-interval '1 second'",
);
await as();
assert.equal((await watch(ticket)).phase, "countdown");
await play(a, "answer", { round: 0, answer: ["rain"] });
const live = await watch(ticket);
assert.deepEqual(Object.keys(live).sort(), [
  "left",
  "mode",
  "phase",
  "players",
  "round",
  "title",
  "total",
]);
for (const p of live.players) {
  assert.deepEqual(Object.keys(p).sort(), ["hero", "name", "score"]);
  assert.equal(p.score, 0);
}
assert.equal((await watch(ticket)).prompt, undefined);
assert.equal(await query("quest_tv_link_display($1,true,true)", a), ticket);
const opted = await watch(ticket);
assert.equal(opted.prompt, "What falls from clouds?");
assert(!/secret|rain|answer|key/i.test(JSON.stringify(opted)));
await query("quest_tv_link_display($1,true,false)", a);
assert.equal((await watch(ticket)).prompt, undefined);
console.log("PASS tv current text opt-in and opt-out, no answers");
await play(b, "answer", { round: 0, answer: ["ice"] });
assert((await watch(ticket)).players[0].score > 0);
await link(a, false);
assert.equal(await watch(ticket), null);
assert.equal((await watch(other)).phase, "reveal");
await db.exec(
  "reset role;update quest_private.matches set deadline=now()-interval '1 second'",
);
await as();
await play(b, "state");
assert.equal((await watch(other)).phase, "finished");
const abandoned = crypto.randomUUID();
await play(abandoned, "find", join);
const expired = await link(abandoned);
assert.equal((await watch(expired)).phase, "waiting");
await db.exec(
  "reset role;update quest_private.matches set expires=now()-interval '1 minute' where phase='waiting'",
);
await as();
assert.equal(await watch(expired), null);
assert.equal(await link(abandoned), null);
console.log("PASS expired spectator denied");
await as(owner);
await run("revoke", { id, code });
await as();
assert.equal(await watch(other), null);
console.log(
  "PASS ticket isolation, read-only clock, privacy, delayed scoring, revocation, podium, unpublished quiz",
);
await db.close();
