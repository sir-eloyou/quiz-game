import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { pgcrypto } });
const teacher = crypto.randomUUID(),
  other = crypto.randomUUID(),
  classId = crypto.randomUUID(),
  id = crypto.randomUUID();
await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated;
create table auth.users(id uuid primary key); insert into auth.users values('${teacher}'),('${other}');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
await db.exec(readFileSync("supabase/migrations/0006_classroom.sql", "utf8"));
const as = (uid) =>
  db.exec(`set role ${uid ? "authenticated" : "anon"}; set test.uid='${uid}'`);
const rpc = async (op, args) =>
  (
    await db.query("select classroom($1,$2) as data", [
      op,
      JSON.stringify(args),
    ])
  ).rows[0].data;
await as(teacher);
await rpc("roster", {
  id: classId,
  name: "A",
  students: [{ id: "001", name: "Jane" }],
  pins: [{ id: "001", pin: "123456" }],
});
const quiz = {
  id,
  title: "Art",
  bonus: true,
  speed: false,
  questions: [
    "True / false",
    "Multiple select",
    "Type answer",
    "Pin image",
    "Poll",
    "Word cloud",
    "Matching",
    "Puzzle",
    "Image quiz",
    "Multiple choice",
  ].map((kind, i) => ({
    kind,
    seconds: 90,
    points: 1000,
    options: [{ id: "a", match: "hidden" }],
    note: "hidden",
    key: i === 1 ? ["a", "b"] : i === 3 ? ["10", "50"] : ["a"],
  })),
};
await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)", [
  id,
  JSON.stringify(quiz),
]);
const code = await rpc("host", { classId, quiz });
await as(other);
assert.equal((await db.query("select * from desk_games")).rows.length, 0);
await assert.rejects(rpc("state", { code }));
await as("");
const join = { code, name: "Player", student: "001", pin: "123456", look: {} };
assert.ok((await rpc("join", { ...join, pin: "000000" })).error);
const token = await rpc("join", join);
assert.equal(await rpc("join", join), token);
for (let idx = 0; idx < 10; idx++) {
  await as(teacher);
  await rpc("advance", { code, phase: idx ? "reveal" : "lobby", idx: idx - 1 });
  await as("");
  const state = await rpc("state", { code, token });
  assert.ok(
    !JSON.stringify(state).includes("hidden") &&
      !state.q.key &&
      !state.board[0].student,
  );
  const answer = [
    ["a"],
    ["b", "a"],
    [" A "],
    ["12", "51"],
    ["a"],
    ["sun"],
    ["a"],
    ["a"],
    ["a"],
    ["wrong"],
  ][idx];
  await rpc("answer", { code, token, idx, answer });
  await rpc("answer", { code, token, idx, answer });
  assert.equal((await rpc("state", { code, token })).board[0].last, null);
  await as(teacher);
  await rpc("advance", { code, idx, phase: "open" });
  const reveal = await rpc("state", { code });
  assert.equal(
    reveal.board[0].last.correct,
    [4, 5].includes(idx) ? null : idx !== 9,
  );
}
await rpc("advance", { code, idx: 9, phase: "reveal" });
assert.equal((await rpc("state", { code })).board[0].score, 7350);
console.log(
  "Classroom SQL passed • ownership, PIN, reconnect, 10 types, reveal, idempotent scoring and streaks",
);
await db.close();
