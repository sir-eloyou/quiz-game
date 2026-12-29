import { fixture } from "./quest-fixture.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { db, owner, reviewer, id, member, source, share, as, sql, run } =
  await fixture();
const call = async (op, args = {}) =>
  (
    await db.query("select public.quest_owner_review($1,$2) as v", [
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
const publish = (code, reason = "Verified answers") =>
  call("publish", { code, reason });
const code = await share("pending");
await db.exec("reset role");
await db.exec(sql("20270110120000_owner_review"));
for (const uid of [null, member, owner, reviewer]) {
  await as(uid);
  await assert.rejects(call("mine"));
  await assert.rejects(publish(code));
  await assert.rejects(
    call("publish", { code, reason: "ok", actor: owner, role: "owner-admin" }),
  );
  await assert.rejects(
    db.query("insert into quest_private.owner_admin(member) values($1)", [uid]),
  );
  await assert.rejects(db.exec("delete from quest_private.owner_review_log"));
  await assert.rejects(
    db.exec("update quest_private.editions set access='public'"),
  );
}
console.log(
  "PASS anon, member, creator, other reviewer, spoofing, private writes",
);
await db.exec("reset role");
await db.query("insert into quest_private.reviewers values($1)", [owner]);
await as(owner);
await assert.rejects(run("approve", { code }));
await assert.rejects(run("reject", { code }));
await assert.rejects(publish(code));
assert.deepEqual(await run("queue"), []);
await db.exec("reset role");
await db.query("insert into quest_private.owner_admin(member) values($1)", [
  owner,
]);
await assert.rejects(
  db.exec("update quest_private.editions set questions='[]'"),
);
await as(owner);
assert.equal((await call("mine")).pending[0].code, code);
for (const r of ["", " \n\t ", null, {}, "x".repeat(501)])
  await assert.rejects(publish(code, r));
await assert.rejects(run("approve", { code }));
await assert.rejects(run("reject", { code }));
await assert.rejects(call("publish", { code, reason: "ok", owner }));
await assert.rejects(run("open", { code }));
await db.query(
  "update desk_docs set data=jsonb_set(data,'{title}',to_jsonb('Updated'::text)) where id=$1",
  [id],
);
await assert.rejects(publish(code));
source.title = "Updated";
const stale = await share("pending"),
  fresh = await share("pending");
await assert.rejects(publish(stale));
await db.exec("reset role");
await db.exec(
  "create function public.fail_audit() returns trigger language plpgsql as $$begin raise exception 'forced audit failure'; end$$;create trigger fail_audit before insert on quest_private.owner_review_log for each row execute function public.fail_audit()",
);
await as(owner);
await assert.rejects(publish(fresh), /forced audit failure/);
assert.equal((await call("mine")).pending[0].code, fresh);
await db.exec(
  "reset role;drop trigger fail_audit on quest_private.owner_review_log",
);
await as(owner);
assert.equal(await publish(fresh), true);
await assert.rejects(publish(fresh));
assert.equal((await call("mine")).history.length, 1);
await db.exec("reset role");
assert.deepEqual(
  (
    await db.query(
      "select actor,owner,quiz_id,revision,decision,reason,decided_at is not null as timed from quest_private.owner_review_log",
    )
  ).rows,
  [
    {
      actor: owner,
      owner,
      quiz_id: id,
      revision: fresh,
      decision: "approve",
      reason: "Verified answers",
      timed: true,
    },
  ],
);
console.log(
  "PASS legacy pending, blank reason, immutable editions, edit invalidation, replay, audit failure rollback and all audit fields",
);
await as(owner);
await db.query(
  "update desk_docs set data=jsonb_set(data,'{title}',to_jsonb('Revised'::text)) where id=$1",
  [id],
);
source.title = "Revised";
const revised = await share("pending");
await as();
assert.equal((await run("library"))[0].title, "Updated");
await as(member);
await run("report", { code: fresh });
await as(owner);
await assert.rejects(publish(revised), /Independent/);
await assert.rejects(run("approve", { code: fresh }));
await as(reviewer);
await run("reject", { code: fresh });
await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)", [
  id,
  source,
]);
const other = await share("pending");
await assert.rejects(run("approve", { code: other }));
await as(owner);
await assert.rejects(publish(other));
await run("approve", { code: other });
await db.exec("reset role");
await db.query("delete from quest_private.reviewers where member=$1", [owner]);
await as(owner);
await assert.rejects(publish(revised));
await db.exec("reset role");
await db.exec(
  readFileSync("supabase/rollback/20270110120000_owner_review.sql", "utf8"),
);
assert.equal(
  (await db.query("select * from quest_private.owner_review_log")).rows.length,
  1,
);
await as(reviewer);
await run("approve", { code: revised });
console.log(
  "PASS public snapshot, reports, cross-owner isolation, independent moderation, revocation and rollback",
);
await db.close();
