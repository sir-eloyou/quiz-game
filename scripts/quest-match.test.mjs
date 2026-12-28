import { matchSchema } from "./room-tv.test.mjs";
import assert from "node:assert/strict";
import { fixture } from "./quest-fixture.mjs";
const { db, owner, member, reviewer, id, run, as, sql, share } =
  await fixture();
await db.exec("reset role");
await db.exec(sql("20261231120000_quest_matches"));
await matchSchema(db, sql);
await as(owner);
const code = await share("pending");
const make = () => crypto.randomUUID();
const call = async (op, token, data = {}) =>
  (
    await db.query("select public.quest_match($1,$2) as value", [
      op,
      JSON.stringify({ token, ...data }),
    ])
  ).rows[0].value;
const find = (k, mode = "classic") =>
  call("find", k, { code, mode, nickname: "Sunny Owl", hero: "fox" });
const pass = async (k, seconds = 1) => {
  await db.exec("reset role");
  await db.query(
    "update quest_private.matches set deadline=clock_timestamp()-$2::int*interval '1 second' where first_key=$1",
    [k, seconds],
  );
  await as();
};
const a = make(),
  b = make(),
  c = make();
await as();
assert.equal((await find(a)).phase, "unavailable");
await as(reviewer);
await run("approve", { code });
await as();
await assert.rejects(db.query("select * from quest_private.matches"));
assert.equal((await find(a)).phase, "waiting");
assert.equal((await find(c, "racing")).phase, "waiting");
assert.equal((await find(b)).phase, "ready");
assert.equal((await call("ready", a)).phase, "ready");
assert.equal((await call("ready", b)).phase, "countdown");
assert.equal(
  (await call("answer", b, { round: 0, answer: ["rain"] })).submitted,
  false,
);
await pass(a);
const open = await call("state", a);
assert.equal(open.phase, "open");
assert(
  !JSON.stringify(open).includes("rain") && !JSON.stringify(open).includes(b),
);
const correct = { round: 0, answer: ["rain"], points: 30000 };
assert.equal(
  (await call("answer", a, { ...correct, round: 1 })).submitted,
  false,
);
assert.equal((await call("answer", a, correct)).players[0].score, 0);
assert.equal(
  (await call("answer", a, { round: 0, answer: ["wrong"] })).submitted,
  true,
);
const revealed = await call("answer", b, { round: 0, answer: ["wrong"] });
assert.equal(revealed.phase, "reveal");
assert(revealed.players[0].score > 0 && revealed.players[0].score <= 1000);
assert.equal(revealed.players[1].score, 0);
await pass(a);
assert.deepEqual((await call("state", a)).players, revealed.players);
assert.equal((await call("state", a)).phase, "finished");
console.log(
  "PASS public-only, mode separation, ready, countdown, early and stale rejection, private keys, duplicate and score protection",
);
await as(member);
assert.equal((await call("state", a)).phase, "expired");
await as();
assert.equal((await call("leave", c)).phase, "cancelled");
const x = make(),
  y = make();
await find(x);
await find(y);
await call("ready", x);
await call("ready", y);
await pass(x);
await call("answer", x, correct);
await pass(x, 7);
const ended = await call("answer", y, correct);
assert.equal(ended.phase, "finished");
assert(ended.players[0].score > 0);
assert.equal(ended.players[1].score, 0);
console.log(
  "PASS identity binding, cancellation, reconnect past deadline and late-answer rejection",
);
await db.exec("reset role; truncate quest_private.match_limits");
await as();
const keys = Array.from({ length: 50 }, make);
for (const k of keys) await find(k);
for (const k of keys) assert.equal((await call("state", k)).phase, "ready");
await db.exec("reset role");
assert.equal(
  (
    await db.query(
      "select count(*) as n from quest_private.matches where phase='ready'",
    )
  ).rows[0].n,
  25,
);
await as();
for (let i = 0; i < 10; i++) await find(make());
assert((await find(make())).error);
await as(owner);
await run("revoke", { id, code });
await as();
assert.equal((await call("state", keys[0])).phase, "unavailable");
console.log(
  "PASS 50 synthetic players in 25 pairs, join rate limit and revoked access",
);
await db.exec("reset role; truncate quest_private.match_limits");
await as(owner);
const puzzle = {
  id: make(),
  title: "Two rounds",
  questions: [
    {
      kind: "Speed Hunt",
      text: "Find three",
      options: [],
      key: ["CAT", "DOG", "SUN"],
    },
    {
      kind: "Type answer",
      text: "What falls from clouds?",
      options: [],
      key: ["rain"],
    },
  ],
};
await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)", [
  puzzle.id,
  JSON.stringify(puzzle),
]);
const edition = await run("share", {
  id: puzzle.id,
  source: puzzle,
  questions: puzzle.questions,
  access: "pending",
});
await as(reviewer);
await run("approve", { code: edition });
const join = (k) =>
  call("find", k, {
    code: edition,
    mode: "racing",
    nickname: "Mint Fox",
    hero: "fox",
  });
const one = make(),
  two = make(),
  third = make();
await as(member);
assert.equal((await join(one)).phase, "waiting");
assert.equal((await join(one)).phase, "waiting");
assert.equal((await join(two)).phase, "waiting");
await call("leave", two);
await call("ready", one);
await as();
assert.equal((await join(third)).phase, "ready");
await as(member);
await call("ready", one);
await as();
await call("ready", third);
await pass(one);
await as(member);
await call("answer", one, { round: 0, answer: ["CAT", "CAT"] });
await as();
const result = await call("answer", third, {
  round: 0,
  answer: ["CAT", "DOG", "SUN"],
});
assert(result.players[0].score > 290 && result.players[0].score <= 333);
assert(result.players[1].score > 900 && result.players[1].score <= 1000);
await pass(one);
const next = await call("answer", third, { round: 0, answer: ["rain"] });
assert.equal(next.round, 1);
assert.equal(next.submitted, false);
assert.deepEqual(next.players, result.players);
await pass(one, 7);
assert.deepEqual((await call("state", third)).players, result.players);
const idle = make();
await join(idle);
await join(make());
await pass(idle);
assert.equal((await call("ready", idle)).phase, "cancelled");
console.log(
  "PASS same-account pairing blocked, repeat search, ready timeout, Speed Hunt partial awards once, round advance and stale answers",
);
await db.exec("reset role;delete from quest_private.match_limits");
await as();
const custom = make(),
  other = make();
for (const nickname of [
  "x",
  "name@example.com",
  "http://site",
  "123456789",
  "Bad123456",
  "<script>",
  "f u c k",
]) {
  assert(
    (
      await call("find", make(), {
        code: edition,
        mode: "classic",
        nickname,
        hero: "nt-peter",
      })
    ).error,
  );
}
assert(
  (
    await call("find", make(), {
      code: edition,
      mode: "classic",
      nickname: "Cloud Fox",
      hero: "unknown",
    })
  ).error,
);
assert.equal(
  (
    await call("find", custom, {
      code: edition,
      mode: "classic",
      nickname: "  Bright Willow  ",
      hero: "nt-peter",
    })
  ).players[0].name,
  "Bright Willow",
);
const joined = await call("find", other, {
  code: edition,
  mode: "classic",
  nickname: "bright willow",
  hero: "scripture-nephi",
});
assert.equal(joined.players[1].name, "bright willow 2");
assert.equal(joined.players[1].hero, "scripture-nephi");
assert.equal((await call("state", custom)).players[0].hero, "nt-peter");
console.log(
  "PASS typed guest nickname validation, categorized guest hero identity, duplicate display disambiguation, reconnect",
);
await db.close();
