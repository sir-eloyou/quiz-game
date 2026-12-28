import assert from "node:assert/strict";
import { fixture } from "./quest-fixture.mjs";
export async function roomSchema(f) {
  const { db, sql, owner } = f;
  await db.exec("reset role");
  await db.exec(`
alter table desk_games add paused_at timestamptz, add challenge text default 'standard';
create table games(id uuid primary key,host_id uuid,join_code text,status text,quiz_id uuid,current_question_index int,question_started_at timestamptz);
create table questions(id uuid primary key,quiz_id uuid,position int,time_limit int,text text default 'Current prompt');
create table players(id uuid primary key,game_id uuid,character_id text,joined_at timestamptz,score int);
create table answers(game_id uuid,question_id uuid,player_id uuid,points int);
insert into games values(gen_random_uuid(),'${owner}','123456','playing',gen_random_uuid(),1,now());
insert into questions(id,quiz_id,position,time_limit) select gen_random_uuid(),quiz_id,n,30 from games cross join generate_series(1,2)n;
insert into players select gen_random_uuid(),id,'panda',now(),1500 from games;
insert into answers select game_id,q.id,p.id,case when position=1 then 500 else 1000 end from questions q cross join players p;
`);
  await db.exec(sql("20270103120000_room_tv"));
}
export async function rooms(f) {
  const { db, owner } = f;
  await roomSchema(f);
  const players = ["fox", "panda", "ot-deborah"].map((characterId, i) => ({
    name: "Secret " + i,
    student: "private",
    token: crypto.randomUUID(),
    id: crypto.randomUUID(),
    look: { characterId, color: "blue", item: "none" },
    score: 900 - i * 100,
    previous: 200 - i * 50,
    answers: {},
  }));
  const quiz = {
    title: "Private class",
    questions: [
      {
        kind: "Type answer",
        text: "Confidential",
        key: ["rain"],
        options: [],
        seconds: 30,
        points: 1000,
      },
      { text: "Future item", key: ["tomorrow"] },
    ],
  };
  await db.query(
    "insert into desk_games(code,owner,quiz,roster,players) values('1234567',$1,$2,'{}',$3)",
    [owner, JSON.stringify(quiz), JSON.stringify(players)],
  );
}
async function test() {
  const f = await fixture(),
    { db, owner, member, as } = f;
  await rooms(f);
  const query = async (q, ...args) =>
    (await db.query("select public." + q + " as v", args)).rows[0].v;
  const watch = (t) => query("room_watch($1)", t);
  const link = (pin, enabled = true) =>
    query("room_tv_link($1,$2)", pin, enabled);
  const update = async (q) => {
    await db.exec("reset role;" + q);
    await as();
  };
  await as();
  await assert.rejects(link("1234567"));
  await assert.rejects(db.query("select * from quest_private.room_screens"));
  for (const pin of ["123456", "1234567"]) {
    await as(owner);
    const t = await link(pin);
    assert(t);
    assert.equal(await link(pin), t);
    await as(member);
    assert.equal(await link(pin), null);
    assert.equal(await link(pin, false), null);
    await as();
    const initial = await watch(t);
    assert(
      !/Secret|private|Confidential|Future|rain|tomorrow|123456|token|student|answers|quiz_id/i.test(
        JSON.stringify(initial),
      ),
    );
    assert.equal(initial.players[0].name, "Player 1");
    assert.equal(initial.prompt, null);
    await as(owner);
    assert.equal(await query("room_tv_link($1,true,true)", pin), t);
    await as();
    assert.equal(
      (await watch(t)).prompt,
      pin.length === 6 ? "Current prompt" : null,
    );
    if (pin.length === 7) {
      for (const [setting, mode] of [
        ["{}", "Classic"],
        ['{"arena":"boss"}', "Boss Battle"],
        ['{"arena":"tug"}', "Tug of War"],
        ['{"racing":true}', "Racing"],
        ['{"teamCount":2}', "Teams"],
      ]) {
        await update(
          `update desk_games set idx=0,started=now(),phase='open',quiz=(quiz-'arena'-'racing'-'teamCount')||'${setting}'::jsonb`,
        );
        const live = await watch(t);
        assert.equal(live.mode, mode);
        assert.equal(live.prompt, "Confidential");
        assert(
          !/Future|tomorrow|rain|Secret|student|token/.test(
            JSON.stringify(live),
          ),
        );
        assert.equal(live.players[0].score, 200);
        assert.equal(live.players[2].hero, "ot-deborah");
      }
      for (const mode of ["remix", "survival", "quest"]) {
        await update(
          `update desk_games set challenge='${mode}',paused_at=now()`,
        );
        const paused = await watch(t);
        assert.equal(paused.mode.toLowerCase(), mode);
        assert.equal(paused.phase, "paused");
        assert.equal(paused.players[0].score, 200);
      }
      await update("update desk_games set phase='reveal'");
      assert.equal((await watch(t)).players[0].score, 900);
      await update("update desk_games set phase='finished',idx=1");
      assert.equal((await watch(t)).phase, "finished");
      assert.deepEqual(
        (await watch(t)).players.map((p) => p.score),
        [900, 800, 700],
      );
      await update("update desk_games set archived=true");
      assert.equal(await watch(t), null);
      await update("update desk_games set archived=false");
    } else {
      assert.equal(initial.players[0].score, 500);
      await update(
        "update games set question_started_at=now()-interval '40 seconds'",
      );
      assert.equal((await watch(t)).players[0].score, 1500);
    }
    await as(owner);
    await link(pin, false);
    assert.equal(await watch(t), null);
    const second = await link(pin);
    assert.notEqual(second, t);
    await update("update quest_private.room_screens set expires=now()");
    assert.equal(await watch(second), null);
    console.log(
      "PASS",
      pin.length,
      "digit host ownership, no identifiers, hidden scores, revocation, reissue and expiry",
    );
  }
  await db.close();
}
if (process.argv[1]?.endsWith("room-tv.test.mjs")) await test();
export async function matchSchema(db, sql) {
  await db.exec(sql("20270101120000_quest_tv"));
  await db.exec(sql("20270102120000_quest_groups"));
  await roomSchema({
    db,
    sql,
    owner: (await db.query("select id from auth.users limit 1")).rows[0].id,
  });
  await db.exec(sql("20270105120000_match_tv_prompt"));
  await db.exec(sql("20270106120000_quest_match_guest_profile"));
}
