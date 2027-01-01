import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture } from "./quest-fixture.mjs";

// Isolated synthetic database only. No hosted project or real accounts.
const { db, owner, reviewer, member, id, classId, share, run, as, sql } = await fixture();
const ownerReview = async (op, args) => (await db.query(
  "select public.quest_owner_review($1,$2) v", [op, JSON.stringify(args)]
)).rows[0].v;
try {
  const existing = await share("link", true);
  await db.exec("reset role");
  await db.exec(sql("20270110120000_owner_review"));
  await db.exec(readFileSync("supabase/review/owner_report_status.sql", "utf8"));
  await db.exec(readFileSync("supabase/review/master_admin_reports.sql", "utf8"));
  await db.query("insert into quest_private.reviewers values($1)", [owner]);
  await db.query("insert into quest_private.owner_admin(member) values($1)", [owner]);
  const expiry = (await db.query("select expires from quest_private.editions where code=$1", [existing])).rows[0].expires;
  await db.exec(sql("20270114120000_private_quiz_link_sunset"));

  await as(owner);
  await assert.rejects(share("link", true), /New private links are disabled/);
  const pending = await share("pending");
  assert.equal(await ownerReview("publish", {code: pending, reason: "Synthetic review"}), true);
  const assignment = await share("class");
  await as(reviewer);
  assert.equal((await run("open", {code: existing})).access, "link");
  assert.equal((await run("open", {code: pending})).access, "public");
  await as(owner);
  const next = await share("pending");
  await as(reviewer);
  assert.equal(await run("approve", {code: next}), true);
  assert.equal((await run("open", {code: existing})).access, "link");
  assert.equal((await run("open", {code: next})).access, "public");
  await db.exec("reset role");
  assert.equal((await db.query("select expires from quest_private.editions where code=$1", [existing])).rows[0].expires.getTime(), expiry.getTime());
  assert.equal((await db.query("select access from quest_private.editions where code=$1", [assignment])).rows[0].access, "class");
  // Existing expired links remain inaccessible; owner can still explicitly revoke.
  const expired = crypto.randomUUID();
  await db.query("insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests,expires) values($1,$2,$3,'Expired','[]','link',true,now()-interval '1 day')", [expired, owner, id]);
  await as();
  await assert.rejects(run("open", {code: expired}));
  await as(owner);
  await run("revoke", {id, code: existing});
  await as();
  await assert.rejects(run("open", {code: existing}));
  console.log("PASS: private creation disabled; existing links, expiry, class and public approval preserved");
} finally { await db.close(); }
