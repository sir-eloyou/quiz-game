import assert from "node:assert/strict";
import { fixture } from "./quest-fixture.mjs";
const { db, owner, member, reviewer, id, classId, run, as, share } =
  await fixture();
const code = await run("invite", { classId });
const assignment = await share("class");
await as();
await assert.rejects(run("join", { code }));
await assert.rejects(run("open", { code: assignment }));
await as(member);
await assert.rejects(share("link"));
await assert.rejects(run("invite", { classId }));
await run("join", { code });
await assert.rejects(run("join", { code }));
assert.deepEqual(await run("joined"), [{ name: "Science", id: classId }]);
assert.equal((await run("library")).length, 1);
assert(
  !JSON.stringify(await run("open", { code: assignment })).includes("secret"),
);
await assert.rejects(db.query("select * from quest_private.editions"));
await as(owner);
await run("remove", { classId, member });
await as(member);
await assert.rejects(run("open", { code: assignment }));
console.log(
  "PASS owner isolation, single-use invite, membership, removal, private tables",
);
await as(owner);
const restricted = await share("link");
await as();
await assert.rejects(run("open", { code: restricted }));
await as(owner);
const link = await share("link", true);
await as();
const opened = await run("open", { code: link });
assert(!JSON.stringify(opened).includes("rain"));
assert.deepEqual(await run("submit", { code: link, answers: [["Rain"]] }), {
  guest: true,
  points: 1000,
  total: 1000,
});
await as(owner);
assert.equal((await run("status", { id }))[0].guestCount, 1);
await run("revoke", { id, code: link });
await as();
await assert.rejects(run("submit", { code: link, answers: [["Rain"]] }));
console.log("PASS guest opt-in, answer privacy, scoring and revocation");
await as(owner);
const pending = await share("pending");
await assert.rejects(run("approve", { code: pending }));
await as();
assert.deepEqual(await run("library"), []);
await as(reviewer);
await run("approve", { code: pending });
await as(owner);
await share("pending");
await as(member);
assert.equal((await run("library"))[0].code, pending);
await run("report", { code: pending });
await as(reviewer);
assert.equal((await run("queue")).length, 2);
await run("reject", { code: pending });
assert.deepEqual(await run("library"), []);
await db.exec("reset role");
assert.equal(
  (await db.query("select count(*) as n from desk_games")).rows[0].n,
  0,
);
console.log(
  "PASS review, prior version, report, takedown, no gradebook writes",
);
await as(owner);
const expired = await share("link", true);
const old = await run("invite", { classId });
await db.exec(
  "reset role; update quest_private.invites set expires=now()-interval '1 minute'; update quest_private.editions set expires=now()-interval '1 minute' where access='link'",
);
await as(member);
await assert.rejects(run("open", { code: expired }));
await assert.rejects(run("join", { code: old }));
await as(owner);
const next = await share("link", true);
await db.query(
  "update desk_docs set data=data||jsonb_build_object('archived',true) where id=$1",
  [id],
);
await as();
await assert.rejects(run("open", { code: next }));
console.log("PASS expired link, expired invitation and archived quiz denied");
await db.close();
