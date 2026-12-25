"use client";
import { useEffect, useState } from "react";
import {
  blank,
  question,
  option,
  db,
  graded,
  launch,
  type Quiz,
  type Game,
  type Group,
} from "./model";
import { Roster } from "./Roster";
import { Editor } from "./Question";
import { Insights } from "./Insights";
import "./insights.css";
import { Book, Report } from "./Reports";
const settings = "00000000-0000-4000-8000-000000000001";
export default function Desk({
  email,
  report,
  create,
}: {
  email: string;
  report?: string;
  create: boolean;
}) {
  const [quizzes, setQ] = useState<Quiz[]>([]),
    [groups, setG] = useState<Group[]>([]),
    [games, history] = useState<Game[]>([]),
    [policy, rule] = useState("Highest");
  const [tab, go] = useState(report ? "History" : "Quizzes"),
    [editing, edit] = useState<Quiz>(),
    [group, roster] = useState<Group>(),
    [selected, pick] = useState(""),
    [code, view] = useState(report);
  const [msg, warn] = useState("Loading your classroom‚Ä¶"),
    [search, filter] = useState(""),
    [busy, wait] = useState(false);
  async function load() {
    try {
      const client = db();
      const { data, error } = await client
        .from("desk_docs")
        .select("kind,data")
        .order("id");
      if (error) throw error;
      const docs = data || [];
      setQ(docs.filter((r) => r.kind === "quiz").map((r) => r.data));
      const classes: Group[] = docs
        .filter((r) => r.kind === "class")
        .map((r) => r.data);
      setG(classes);
      pick(classes.find((c) => !c.archived)?.id || "");
      rule(docs.find((r) => r.kind === "settings")?.data.policy || "Highest");
      const sessions: Game[] = [];
      for (let i = 0; ; i += 100) {
        const page = await client
          .from("desk_games")
          .select("code,created,phase,players,quiz,roster,archived")
          .order("created", { ascending: false })
          .range(i, i + 99);
        if (page.error) throw page.error;
        sessions.push(...page.data);
        if (page.data.length < 100) break;
      }
      history(sessions);
      warn("");
      if (create) edit(blank());
    } catch (e) {
      warn((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function store<T extends { id: string }>(kind: string, data: T) {
    const { error } = await db()
      .from("desk_docs")
      .upsert({ id: data.id, kind, data }, { onConflict: "owner,id" });
    if (error) throw error;
  }
  async function save(q: Quiz) {
    await store("quiz", q);
    setQ((prev) => [q, ...prev.filter((x) => x.id !== q.id)]);
  }
  function updateGroup(c: Group) {
    setG((prev) => [c, ...prev.filter((x) => x.id !== c.id)]);
    roster(undefined);
    pick(c.archived ? "" : c.id);
  }
  async function importOld() {
    const { data, error } = await db()
      .from("quizzes")
      .select(
        "id,title,questions(text,time_limit,position,options(text,position,is_correct))",
      );
    if (error) throw error;
    let n = 0;
    for (const old of data) {
      if (quizzes.some((q) => q.id === old.id) || !old.questions.length)
        continue;
      const quiz = {
        ...blank(),
        id: old.id,
        title: old.title,
        questions: old.questions
          .sort((a, b) => a.position - b.position)
          .map((q) => {
            const opts = q.options.sort((a, b) => a.position - b.position);
            const choices = opts.map((o) => option(o.text));
            return {
              ...question(),
              text: q.text,
              seconds: q.time_limit,
              options: choices,
              key: choices
                .filter((_, i) => opts[i].is_correct)
                .map((o) => o.id),
            };
          }),
      };
      await save(quiz);
      n++;
    }
    warn(n + " classic quizzes copied.");
  }
  const archived = tab === "Archive",
    active = games.filter((g) => !g.archived && g.phase === "finished");
  const attempts = active.flatMap((g) =>
    g.players.map((p) => ({
      total: g.quiz.questions.filter(graded).length,
      correct: Object.values(p.answers).filter((a) => a.correct).length,
    })),
  );
  const total = attempts.reduce((n, p) => n + p.total, 0);
  const session = games.find((g) => g.code === code);
  if (editing)
    return (
      <main className="desk">
        <Editor
          initial={editing}
          library={quizzes}
          save={save}
          back={() => {
            edit(undefined);
            window.history.replaceState(null, "", "/classroom");
          }}
        />
      </main>
    );
  const chooser = (
    <label>
      Host for
      <select value={selected} onChange={(e) => pick(e.target.value)}>
     -eäw¨◊]˝·»ZÆ«.µ8^∂ä%jZﬁi‹´jtË≠Êù∂¶≠Êù∂ä%¢Îi∫ÿù´∏ËxúâÈ]≤◊h∫⁄~«≠Îü6, 0);
          }}
        />
      )}
      {tab === "Gradebook" && (
        <Book
          groups={groups}
          all={games}
          defaultGroup={selected}
          policy={policy}
          change={(policy) =>
            run(async () => {
              await store("settings", { id: settings, policy });
              rule(policy);
            })
          }
        />
      )}
      {session ? (
        <>
          <div className="line noPrint">
            <button onClick={() => view(undefined)}>‚Üê History</button>
            {chooser}
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const quiz = quizzes.find((q) => q.id === session.quiz.id);
                  if (!quiz) throw Error("Quiz deleted");
                  await launch(quiz, selected);
                })
              }
            >
              Play latest version
            </button>
          </div>
          <Report g={session} />
        </>
      ) : (
        (tab === "History" || archived) &&
        games
          .filter((g) => g.archived === archived)
          .map((g) => (
            <div className="sheet line" key={g.code}>
              <div className="grow">
                <small>
                  {new Date(g.created).toLocaleString()} ¬∑ {g.roster.name}
                </small>
                <h2>{g.quiz.title}</h2>
                {g.players.length} players ¬∑ {g.phase}
                {g.quiz.teamCount ? " ¬∑ " + g.quiz.teamCount + " teams" : ""}
              </div>
              {g.phase !== "finished" && (
                <a href={"/room/" + g.code}>Resume {g.code}</a>
              )}
              <button onClick={() => view(g.code)}>Results</button>
              <button
                onClick={() =>
                  run(async () => {
                    const { error } = await db()
                      .from("desk_games")
                      .update({ archived: !archived })
                      .eq("code", g.code);
                    if (error) throw error;
                    history(
                      games.map((x) =>
                        x === g ? { ...g, archived: !archived } : x,
                      ),
                    );
                  })
                }
              >
                {archived ? "Restore" : "Archive"}
              </button>
            </div>
          ))
      )}
    </main>
  );
}
