import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

import { readFileSync } from "node:fs";
export async function fixture() {
  // Native PostgreSQL CI is restricted to the isolated local synthetic service.
  // Normal tests retain PGlite. Never point this fixture at a deployed database.
  let db;
  if (process.env.QUEST_TEST_PG_URL) {
    const url=new URL(process.env.QUEST_TEST_PG_URL);
    if (url.hostname!=="127.0.0.1"||url.pathname!=="/quest_fixture"||url.port!=="5432") throw Error("Synthetic local PostgreSQL service only");
    const {Client}=await import("pg");const client=new Client({connectionString:url.href});await client.connect();
    db={query:(q,args)=>client.query(q,args),exec:(q)=>client.query(q),close:()=>client.end()};
  } else db = new PGlite({ extensions: { pgcrypto } });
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
  return {
    db,
    owner,
    member,
    reviewer,
    id,
    classId,
    source,
    run,
    as,
    sql,
    share,
  };
}
