import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite({ extensions: { pgcrypto } });
const [owner, member, reviewer, id, classId] = Array.from({ length: 5 }, () =>
  crypto.randomUUID(),
);
const source = {
  id,
  title: "Clouds",
  questions: [
    {
      kind: "Type answer",
      text: "What falls from clouds?",
      key: ["rain"],
      options: [],
      note: "secret",
    },
  ],
};
const run = async (op, args = {}) =>
  (
    await db.query("select public.quest_access($1,$2) as val", [
      op,
      JSON.stringify(args),
    ])
  ).rows[0].val;
const as = (uid) =>
  db.exec(
    `set role ${uid ? "authenticated" : "anon"};set test.uid='${uid || ""}'`,
  );
const sql = (name) =>
  readFileSync("supabase/migrations/" + name + ".sql", "utf8");
const setup = `create schema auth; create schema extensions; create role anon; create role authenticated;
create table auth.users(id uuid primary key); insert into auth.users values('${owner}'),('${member}');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`;
await db.exec(setup);
await db.exec(sql("0006_classroom"));
await db.exec(sql("20261230120000_quest_sharing"));
await db.query("insert into auth.users values($1)", [reviewer]);
await db.query("insert into quest_private.reviewers values($1)", [reviewer]);
await as(owner);
await db.query(
  "insert into desk_docs(id,kind,data) values($1,'quiz',$2),($3,'class',$4)",
  [
    id,
    JSON.stringify(source),
    classId,
    JSON.stringify({ name: "Science", students: [{ name: "secret" }] }),
  ],
);
const share = (access, guests = false) =>
  run("share", {
    id,
    source,
    questions: source.questions,
    classId,
    access,
    guests,
  });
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
