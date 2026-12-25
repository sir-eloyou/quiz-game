"use client";
import { useEffect, useState } from "react";
import {
  blank,
  question,
  option,
  db,
  graded,
  launch,
  rpc,
  type Quiz,
  type Game,
  type Group,
} from "./model";
import { Editor } from "./Question";
import { Insights } from "./Insights";
import "./insights.css";
import { Book, Report } from "./Reports";
const settings = "00000000-0000-4000-8000-000000000001";
function Roster({ group, save }: { group: Group; save: (c: Group) => void }) {
  const [name, set] = useState(group.name),
    [text, write] = useState(""),
    [err, warn] = useState(""),
    [busy, pending] = useState(false);
  async function upload(file: File) {
    try {
      if (file.size > 2000000) throw Error("Choose a spreadsheet under 2 MB.");
      if (file.name.endsWith(".xlsx")) {
        const { Workbook } = await import("exceljs");
        const book = new Workbook();
        await book.xlsx.load(await file.arrayBuffer());
        const lines: string[] = [];
        book.worksheets[0].eachRow((row) =>
          lines.push([1, 2, 3].map((i) => row.getCell(i).text).join("\t")),
        );
        write(lines.join("\n"));
      } else write(await file.text());
    } catch (e) {
      warn((e as Error).message);
    }
  }
  async function submit() {
    pending(true);
    try {
      const map = new Map(group.students.map((s) => [s.id, s]));
      const pins: { id: string; pin: string }[] = [];
      if (!name.trim()) throw Error("Name the class.");
      for (const line of text.split(/\r?\n/).filter((l) => l.trim())) {
        const [id, full, pin] = line
          .split(line.includes("\t") ? "\t" : ",")
          .map((s) => s.trim());
        if (["id", "student id"].includes(id.toLowerCase())) continue;
        if (
          !id ||
          !full ||
          !/^\d{6,12}$/.test(pin) ||
          pins.some((p) => p.id === id)
        )
          throw Error(
            "Check each row for a unique ID, name and 6–12 digit PIN.",
          );
        if (map.has(id) && map.get(id)?.name !== full)
          throw Error("This ID belongs to another student. Use a new ID.");
        map.set(id, { id, name: full });
        pins.push({ id, pin });
      }
      const saved = await rpc<Group>("roster", {
        ...group,
        name,
        students: [...map.values()],
        pins,
      });
      write("");
      save(saved);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      pending(false);
    }
  }
  return (
    <section className="sheet stack">
      <h2>Class roster</h2>
      <input
        placeholder="Grade 7 – Rizal"
        value={name}
        onChange={(e) => set(e.target.value)}
      />
      <p>
        Enter one student per line or import Excel with ID, name and a private
        6–12 digit PIN in columns A–C. Use text cells for leading zeros. Enter
        the same ID and name to reset a PIN.
      </p>
      <input
        type="file"
        accept=".xlsx,.csv,.tsv"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      <textarea
        rows={5}
        placeholder="001, Juan Cruz, 629173"
        value={text}
        onChange={(e) => write(e.target.value)}
      />
      {err && <p role="alert">{err}</p>}
      <button className="primary" disabled={busy} onClick={submit}>
        Save class
      </button>
      {group.students.map((s) => (
        <div className="option" key={s.id}>
          {s.id} · {s.name}
        </div>
      ))}
    </section>
  );
}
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
  const [msg, warn] = useState("Loading your classroom…"),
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
        <option value="">Choose class</option>
        {groups
          .filter((c) => !c.archived)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </select>
    </label>
  );
  return (
    <main className="desk stack">
      <section className="banner stack noPrint">
        <small>{email}</small>
        <div className="line">
          <h1>Teacher desk</h1>
          <a href="/demo">Try demo ↗</a>
          <button className="primary" onClick={() => edit(blank())}>
            ＋ Create quiz
          </button>
        </div>
        <div className="stats">
          {[
            [quizzes.filter((q) => !q.archived).length, "Quizzes"],
            [
              groups
                .filter((c) => !c.archived)
                .reduce((n, c) => n + c.students.length, 0),
              "Students",
            ],
            [active.length, "Completed games"],
            [
              total
                ? Math.round(
                    (100 * attempts.reduce((n, p) => n + p.correct, 0)) / total,
                  ) + "%"
                : "—",
              "Class accuracy",
            ],
          ].map(([v, k]) => (
            <div key={k}>
              <b>{v}</b>
              <small>{k}</small>
            </div>
          ))}
        </div>
      </section>
      <nav className="line noPrint">
        {[
          "Quizzes",
          "Classes",
          "Gradebook",
          "Analytics",
          "History",
          "Archive",
        ].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              go(t);
              view(undefined);
              roster(undefined);
              filter("");
            }}
          >
            {t}
          </button>
        ))}
        <a href="/quizzes">Classic quizzes ↗</a>
      </nav>
      {msg && <p role="status">{msg}</p>}
      {tab === "Quizzes" && (
        <div className="quiz-toolbar">
          {chooser}
          <input
            aria-label="Search quizzes"
            placeholder="Search title, grade, subject or quarter"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
          <button disabled={busy} onClick={() => run(importOld)}>
            Import classic quizzes
          </button>
        </div>
      )}
      {(tab === "Quizzes" || archived) && (
        <div className="tiles">
          {quizzes
            .filter(
              (q) =>
                !!q.archived === archived &&
                [q.title, q.grade, q.subject, q.quarter]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            )
            .map((q) => (
              <article className="sheet stack" key={q.id}>
                <small>
                  {[q.subject, q.grade, q.quarter]
                    .filter(Boolean)
                    .join(" · ") || "Quiz"}{" "}
                  · {q.questions.length} questions
                </small>
                <h2>{q.title || "Untitled draft"}</h2>
                <div className="line">
                  {!archived && (
                    <>
                      <button onClick={() => edit(q)}>Edit</button>
                      <button
                        onClick={() =>
                          run(() =>
                            save({
                              ...q,
                              id: crypto.randomUUID(),
                              title: q.title + " copy",
                            }),
                          )
                        }
                      >
                        Duplicate
                      </button>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => run(() => launch(q, selected))}
                      >
                        Host →
                      </button>
                    </>
                  )}
                  <button
                    onClick={() =>
                      run(() => save({ ...q, archived: !archived }))
                    }
                  >
                    {archived ? "Restore" : "Archive"}
                  </button>
                  {archived && (
                    <button
                      onClick={() =>
                        run(async () => {
                          if (
                            !confirm(
                              "Delete this draft permanently? Past results stay saved.",
                            )
                          )
                            return;
                          const { error } = await db()
                            .from("desk_docs")
                            .delete()
                            .eq("id", q.id);
                          if (error) throw error;
                          setQ(quizzes.filter((x) => x !== q));
                        })
                      }
                    >
                      Delete
                    </button>
                  )}
                </div>
              </article>
            ))}
        </div>
      )}
      {tab === "Quizzes" && !quizzes.length && (
        <section className="sheet stack">
          <h2>Start your first classroom game</h2>
          <p>
            Add a roster in Classes, then create a quiz or import your existing
            questions. Host a new session for each section or retake.
          </p>
        </section>
      )}
      {tab === "Classes" && (
        <div className="line">
          <button
            className="primary"
            onClick={() =>
              roster({ name: "", id: crypto.randomUUID(), students: [] })
            }
          >
            ＋ New class
          </button>
        </div>
      )}
      {group && <Roster key={group.id} group={group} save={updateGroup} />}
      {(tab === "Classes" || archived) &&
        groups
          .filter((c) => !!c.archived === archived)
          .map((c) => (
            <div className="line sheet" key={c.id}>
              <h2>{c.name}</h2>
              {c.students.length} students
              <button onClick={() => roster(c)}>Students & PINs</button>
              <button
                onClick={() => {
                  pick(c.id);
                  go("Gradebook");
                  roster(undefined);
                }}
              >
                Grades
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    const next = { ...c, archived: !archived };
                    await store("class", next);
                    updateGroup(next);
                  })
                }
              >
                {archived ? "Restore" : "Archive"}
              </button>
            </div>
          ))}
      {tab === "Analytics" && (
        <Insights
          games={games}
          groups={groups}
          initial={selected}
          edit={(q, classId) => {
            pick(
              groups.some((g) => g.id === classId && !g.archived)
                ? classId
                : "",
            );
            go("Quizzes");
            edit(q);
            window.scrollTo(0, 0);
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
            <button onClick={() => view(undefined)}>← History</button>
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
                  {new Date(g.created).toLocaleString()} · {g.roster.name}
                </small>
                <h2>{g.quiz.title}</h2>
                {g.players.length} players · {g.phase}
                {g.quiz.teamCount ? " · " + g.quiz.teamCount + " teams" : ""}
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
