import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const owner = crypto.randomUUID(),
  other = crypto.randomUUID();
const schema = readFileSync("supabase/migrations/0006_classroom.sql", "utf8");
await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values ('${owner}'),('${other}');
 create function auth.uid() returns uuid language sql as $$select current_setting('test.id')::uuid$$;
 grant usage on schema auth to authenticated;
 ${schema.slice(schema.indexOf("create table public.desk_games"), schema.indexOf("-- Grading"))}
 alter table public.desk_games add column guest_room boolean not null default false;
 insert into public.desk_games(code,owner,created,phase,quiz,roster,players,archived)
 select (1000000+i)::text,case when i=1002 then '${other}' else '${owner}' end::uuid,
 '2026-01-01'::timestamptz,case when i=1 then 'lobby' else 'finished' end,
 jsonb_build_object('title','Sample '||i,'subject','Math','questions','[{"kind":"Poll"},{"kind":"Puzzle","skipped":true},{"kind":"Type answer"}]'::jsonb),
 '{"name":"Orion","students":[{"name":"Private"}]}'::jsonb,
 case when i=1 then '[]' else '[{"token":"Private","answers":{"0":{"correct":true},"1":{"correct":true},"2":{"correct":false}}}]' end::jsonb,
 i=1001 from generate_series(1,1002) as i;`);
await db.exec(
  readFileSync(
    "supabase/migrations/20270109120000_classroom_history.sql",
    "utf8",
  ),
);
await db.exec("set role anon");
await assert.rejects(
  db.query("select public.quest_history(false)"),
  /permission denied/,
);
await db.exec(`reset role; set role authenticated;set test.id='${owner}'`);
async function page(cursor, search = "", status = "", archive = false) {
  return (
    await db.query("select public.quest_history($1,$2,$3,$4,$5) as result", [
      archive,
      search,
      status,
      cursor?.created ?? null,
      cursor?.code ?? null,
    ])
  ).rows[0].result;
}
let last;
const ids = new Set();
for (let i = 0; i < 40; i++) {
  const data = await page(last);
  assert.equal(data.rows.length, 25);
  assert.equal(data.more, i < 39);
  assert.ok(
    !/answers|players|Private|students|token/.test(JSON.stringify(data)),
  );
  for (const r of data.rows) {
    ids.add(r.code);
    assert.equal(r.correct, 0);
    assert.equal(r.total, r.phase === "finished" ? 1 : 0);
  }
  last = data.rows.at(-1);
  if (i === 0)
    await db.exec(
      `reset role;insert into public.desk_games(code,owner,quiz,roster) values('2000000','${owner}','{"title":"Recent","questions":[]}','{}');set role authenticated;`,
    );
}
assert.equal(ids.size, 1000);
assert.ok(!ids.has("1001002") && !ids.has("2000000"));
assert.equal((await page(null, "orion", "active")).rows.length, 1);
assert.equal((await page(null, "Sample 989", "finished")).rows.length, 1);
assert.equal((await page(null, "1000234")).rows.length, 1);
assert.equal((await page(null, "math", "", true)).rows.length, 1);
assert.equal((await page(null, "%")).rows.length, 0);
await db.exec(`set test.id='${other}'`);
assert.deepEqual(
  (await page()).rows.map((r) => r.code),
  ["1001002"],
);
console.log(
  "PASS 1,000 games, 40 tied pages, new insert, archive, filters, scoring, payload, anon denial and owner isolation",
);
await db.close();
