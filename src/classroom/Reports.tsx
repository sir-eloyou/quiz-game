"use client";
import {ClassReview} from "./ClassReview";
import { useState, useEffect } from "react";
import { Battle } from "./Battle";
import { teams } from "./teams";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { Picture } from "./Question";
import {
  signImages,
  graded,
  describe,
  type Group,
  type Game,
  type Student,
  type Player,
} from "./model";
type Cell = string | number;
const sum = (nums: number[]) => nums.reduce((a, b) => a + b, 0);
const mean = (nums: number[]) => (nums.length ? sum(nums) / nums.length : 0);
const percent = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "—";
const size = (g: Game) => g.quiz.questions.filter(graded).length;
const correct = (p: Player) =>
  Object.values(p.answers).filter((a) => a.correct).length;
const who = (g: Game, id: string) => g.players.find((p) => p.student === id);
const rate = (g: Game) =>
  percent(sum(g.players.map(correct)), g.players.length * size(g));
const date = (g: Game) => new Date(g.created).toLocaleDateString();
export async function download(
  rows: Cell[][],
  excel: boolean,
  filename = "quiz-results",
) {
  let file: Blob;
  if (excel) {
    const { Workbook } = await import("exceljs");
    const book = new Workbook(),
      sheet = book.addWorksheet("Results");
    sheet.addRows(rows);
    sheet.columns.forEach((c) => (c.width = 24));
    sheet.getRow(1).font = { bold: true };
    file = new Blob([await book.xlsx.writeBuffer()]);
  } else {
    const csv = rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^(?=\s*[=+@-])/, "'")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = filename + "." + (excel ? "xlsx" : "csv");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function Table({
  rows,
  choose,
}: {
  rows: Cell[][];
  choose?: (i: number) => void;
}) {
  return (
    <>
      <div className="line noPrint">
        <button onClick={() => download(rows, true)}>Excel</button>
        <button onClick={() => download(rows, false)}>CSV</button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <p className="scroll-hint noPrint">← Scroll across to see all columns →</p>
      <div className="scroll" role="region" aria-label="Scrollable results table" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {rows[0].map((c, i) => (
                <th key={i}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>
                    {choose && j === 0 ? (
                      <button onClick={() => choose(i)}>{c}</button>
                    ) : (
                      c
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Report({ g }: { g: Game }) {
  const [media, setMedia] = useState(g.quiz);
  useEffect(() => {
    let live = true;
    signImages(g.quiz)
      .then((q) => {
        if (live) setMedia(q);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [g.quiz]);
  const [selected, pick] = useState<Student>();
  const players = [...g.players].sort((a, b) => b.score - a.score);
  const rows: Cell[][] = [
    [
      "Student",
      "ID",
      ...(g.quiz.teamCount ? ["Team"] : []),
      "Correct",
      "Items",
      "Grade",
      "Game points",
      "Average sec",
      "Best streak",
      ...g.quiz.questions.map((q) => q.text),
    ],
  ];
  for (const student of g.roster.students) {
    const p = who(g, student.id),
      answers = Object.values(p?.answers || {});
    rows.push([
      student.name,
      student.id,
      ...(g.quiz.teamCount ? [p?.team != null ? teams[p.team].name : "—"] : []),
      ...(p
        ? [
            correct(p),
            size(g),
            percent(correct(p), size(g)),
            p.score,
            answers.length
              ? (mean(answers.map((a) => a.ms)) / 1000).toFixed(2)
              : "—",
            Math.max(0, ...answers.map((a) => a.streak)),
            ...g.quiz.questions.map((q, i) =>
              p.answers[i] ? describe(q, p.answers[i].value) : "—",
            ),
          ]
        : ["Absent"]),
    ]);
  }
  const times = players
    .flatMap((p) =>
      Object.values(p.answers)
        .filter((a) => a.correct)
        .map((a) => ({ name: p.name, ms: a.ms })),
    )
    .sort((a, b) => a.ms - b.ms);
  const streak = [...players].sort((a, b) => best(b) - best(a))[0];
  function best(p: Player) {
    return Math.max(0, ...Object.values(p.answers).map((a) => a.streak));
  }
  function climb(p: Player) {
    let worst = 1;
    for (let i = 0; i < g.quiz.questions.length; i++) {
      const score = (r: Player) =>
        sum(
          Object.entries(r.answers)
            .filter(([n]) => +n <= i)
            .map(([, a]) => a.points),
        );
      worst = Math.max(
        worst,
        1 + players.filter((r) => score(r) > score(p)).length,
      );
    }
    return worst - players.indexOf(p) - 1;
  }
  const comeback = [...players].sort((a, b) => climb(b) - climb(a))[0];
  const person = selected && who(g, selected.id);
  return (
    <div className="stack">
      <section className="sheet stack">
        <small>
          {date(g)} · {g.roster.name} · {g.phase}
        </small>
        <h2>{g.quiz.title}</h2>
        {g.phase==="finished"&&!selected&&size(g)>0&&<ClassReview key={g.code} game={g}/>}
        {!!g.quiz.teamCount && g.phase === "finished" && (
          <Battle
            count={g.quiz.teamCount}
            players={g.players}
            phase={g.phase}
          />
        )}
        <p>
          {players.length} of {g.roster.students.length} attended · Class
          accuracy {rate(g)}
        </p>
        <div className="line">
          {times[0] && (
            <b>
              Fastest · {times[0].name} ({times[0].ms / 1000}s)
            </b>
          )}
          {streak && best(streak) > 0 && (
            <b>
              Longest streak · {streak.name} ×{best(streak)}
            </b>
          )}
          {comeback && climb(comeback) > 0 && (
            <b>
              Comeback · {comeback.name} ↑{climb(comeback)}
            </b>
          )}
          {size(g) > 0 &&
            players
              .filter((p) => correct(p) === size(g))
              .map((p) => <b key={p.id}>Perfect · {p.name}</b>)}
        </div>
        <Table rows={rows} choose={(i) => pick(g.roster.students[i])} />
      </section>
      <section className="sheet stack">
        <h2>{selected ? selected.name : "Question analysis"}</h2>
        {selected && (
          <button onClick={() => pick(undefined)}>Class results</button>
        )}
        {media.questions.map((q, i) => {
          if (q.skipped)
            return (
              <p key={i}>
                {i + 1}. {q.text} · Skipped, excluded from grades
              </p>
            );
          const n = players.filter((p) => p.answers[i]?.correct).length;
          const a = person?.answers[i];
          return (
            <div className="stack option" key={i}>
              <b>
                {i + 1}. {q.text}
              </b>
              {q.image && (
                <Picture
                  src={q.image}
                  point={q.kind === "Pin image" ? q.key : undefined}
                />
              )}
              <div className="line">
                {q.options.map((o, n) =>
                  o.image ? (
                    <figure key={o.id}>
                      <img
                        style={{ maxHeight: 100 }}
                        src={o.image}
                        alt={o.text || "Choice"}
                      />
                      <figcaption>{o.text || "Image " + (n + 1)}</figcaption>
                    </figure>
                  ) : null,
                )}
              </div>
              {selected ? (
                <p>
                  {a
                    ? describe(q, a.value) +
                      " · " +
                      (a.correct === null
                        ? "Ungraded"
                        : a.correct
                          ? "Correct"
                          : "Incorrect") +
                      " · " +
                      a.ms / 1000 +
                      "s"
                    : "No answer"}
                </p>
              ) : graded(q) ? (
                <>
                  <progress max={players.length || 1} value={n} />
                  <span>
                    {percent(n, players.length)} correct{" "}
                    {n < players.length * 0.6 ? "· Review with class" : ""}
                  </span>
                </>
              ) : (
                <p>
                  {players
                    .map((p) => describe(q, p.answers[i]?.value))
                    .filter(Boolean)
                    .join(" / ")}
                </p>
              )}
              {graded(q) && <small>Key · {describe(q, q.key)}</small>}
            </div>
          );
        })}
      </section>
    </div>
  );
}

type ScoreItem = { id: string; label: string; value: string };
const scoreValue = (value: string) => {
  const clean = /^(\d+(?:\.\d+)?)%$/.exec(value);
  return clean ? Math.min(100, Math.max(0, Number(clean[1]))) : null;
};
function ClassInsights({
  monthly,
  sections,
  below,
  improved,
}: {
  monthly: ScoreItem[];
  sections: ScoreItem[];
  below: ScoreItem[];
  improved?: { name: string; diff: number };
}) {
  return (
    <section className="gradebook-insights" aria-labelledby="gradebook-insights-title">
      <h2 id="gradebook-insights-title">Class insights</h2>
      <div className="gradebook-chart-grid">
        <section className="gradebook-chart-card gradebook-below" aria-labelledby="gradebook-below-title">
          <div className="gradebook-chart-heading">
            <h3 id="gradebook-below-title">Below 75%</h3>
            <strong className="gradebook-count">{below.length} {below.length === 1 ? "student" : "students"}</strong>
          </div>
          <p>Students below the current gradebook threshold.</p>
          {!below.length ? <p className="gradebook-empty">None</p> : (
            <ul className="gradebook-score-list">
              {below.map(({ id, label, value }) => (
                <li key={id}>
                  <div className="gradebook-score-label"><span>{label}</span><strong>{value}</strong></div>
                  <div className="gradebook-score-track" aria-hidden="true"><span style={{ width: (scoreValue(value) ?? 0) + "%" }} /></div>
                </li>
              ))}
            </ul>
          )}
          {improved && improved.diff > 0 && <p className="gradebook-improved">Most improved · {improved.name} (+{Math.round(improved.diff * 100)} percentage points)</p>}
        </section>
        <section className="gradebook-chart-card gradebook-monthly" aria-labelledby="gradebook-monthly-title">
          <div className="gradebook-chart-heading">
            <h3 id="gradebook-monthly-title">Monthly score trend</h3>
            <small>Selected class · All attempts</small>
          </div>
          <p>Correct graded items as a percentage, oldest month first.</p>
          {!monthly.length || monthly.every(m => scoreValue(m.value) === null) ? (
            <p className="gradebook-empty">No graded attempts for these filters.</p>
          ) : (
            <div className="gradebook-month-chart">
              <div className="gradebook-month-scale" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
              <div className="gradebook-month-scroll" tabIndex={0} role="group" aria-label="Monthly scores, scroll to view more months">
                <ul className="gradebook-month-bars">
                  {monthly.map(({ id, label, value }) => {
                    const n = scoreValue(value);
                    return <li key={id}>
                      <strong>{n === null ? "—" : value}</strong>
                      <div className="gradebook-month-track" aria-hidden="true">
                        {n === null ? <span className="gradebook-no-bar" /> : <span className="gradebook-month-fill" data-chart-value={value} style={{ height: n + "%" }} />}
                      </div>
                      <span>{label}</span>
                      {n === null && <small>No graded attempts</small>}
                    </li>;
                  })}
                </ul>
              </div>
            </div>
          )}
        </section>
        <section className="gradebook-chart-card gradebook-sections" aria-labelledby="gradebook-sections-title">
          <div className="gradebook-chart-heading">
            <h3 id="gradebook-sections-title">All attempts by section</h3>
            <small>All classes · Includes retakes</small>
          </div>
          <p>Compare sections on the same 0–100% scale.</p>
          {!sections.length ? <p className="gradebook-empty">No classes available.</p> : (
            <ul className="gradebook-score-list">
              {sections.map(({ id, label, value }) => {
                const n = scoreValue(value);
                return <li key={id}>
                  <div className="gradebook-score-label"><span>{label}</span><strong>{n === null ? "No graded attempts" : value}</strong></div>
                  <div className={"gradebook-score-track" + (n === null ? " gradebook-score-no-data" : "")} aria-hidden="true">
                    {n !== null && <span style={{ width: n + "%" }} />}
                  </div>
                </li>;
              })}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}

export function Book({
  all,
  groups,
  defaultGroup,
  onClass,
  policy,
  change,
}: {
  all: Game[];
  groups: Group[];
  defaultGroup: string;
  onClass?: (id:string)=>void;
  policy: string;
  change: (s: string) => void;
}) {
  const [group, set] = useState(defaultGroup),
    [subject, filter] = useState(""),
    [quarter, term] = useState(""),
    [since, start] = useState(""),
    [until, end] = useState(""),
    [selected, pick] = useState<Student>();
  const games = all.filter(
    (g) =>
      !g.archived &&
      g.phase === "finished" &&
      (!subject || g.quiz.subject === subject) &&
      (!quarter || g.quiz.quarter === quarter) &&
      (!since || new Date(g.created) >= new Date(since + "T00:00")) &&
      (!until || new Date(g.created) <= new Date(until + "T23:59:59.999")),
  );
  const cls = groups.find((c) => c.id === group),
    sessions = games.filter((g) => g.roster.id === group);
  const quizzes = [
    ...new Map(
      sessions.filter(size).map((g) => [g.quiz.id, g.quiz.title]),
    ).entries(),
  ];
  function record(id: string) {
    let points = 0,
      total = 0;
    const values = quizzes.map(([qid]) => {
      const rounds = sessions
        .filter((g) => g.quiz.id === qid && size(g) && who(g, id))
        .map((g) => ({ n: correct(who(g, id)!), d: size(g) }));
      if (!rounds.length) return "Absent";
      if (policy === "Highest") rounds.sort((a, b) => b.n / b.d - a.n / a.d);
      const d = rounds[0].d,
        n =
          policy === "Average"
            ? d * mean(rounds.map((r) => r.n / r.d))
            : rounds[0].n;
      points += n;
      total += d;
      return +n.toFixed(2) + "/" + d;
    });
    const played = sessions.filter((g) => who(g, id));
    return {
      values,
      grade: percent(points, total),
      ratio: total ? points / total : 1,
      played,
      score: sum(played.map((g) => who(g, id)!.score)),
    };
  }
  const roster = (cls?.students || [])
    .map((st) => ({ st, ...record(st.id) }))
    .sort((a, b) => b.score - a.score);
  const rows: Cell[][] = [
    [
      "Name",
      "ID",
      ...quizzes.map(([, title]) => title),
      "Grade",
      "Attended",
      "Game points",
    ],
    ...roster.map((r) => [
      r.st.name,
      r.st.id,
      ...r.values,
      r.grade,
      r.played.length + "/" + sessions.length,
      r.score,
    ]),
  ];
  const profile = roster.find((r) => r.st.id === selected?.id);
  const progress = roster
    .filter((r) => r.played.filter(size).length > 1)
    .map((r) => {
      const rounds = r.played
        .filter(size)
        .map((g) => correct(who(g, r.st.id)!) / size(g));
      return { name: r.st.name, diff: rounds[0] - rounds[rounds.length - 1] };
    })
    .sort((a, b) => b.diff - a.diff)[0];
  const average = (list: Game[]) =>
    percent(
      sum(list.map((g) => sum(g.players.map(correct)))),
      sum(list.map((g) => g.players.length * size(g))),
    );
  const month = (g: Game) =>
    new Date(g.created).toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
    });
  return (
    <section className="sheet stack">
      <h2>Gradebook</h2>
      <div className="line">
        <label>
          Class
          <select
            value={group}
            onChange={(e) => {
              set(e.target.value);
                onClass?.(e.target.value);
              pick(undefined);
            }}
          >
            <option value="">Select class</option>
            {groups.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Retakes
          <select value={policy} onChange={(e) => change(e.target.value)}>
            {["Highest", "Latest", "Average"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Subject
          <select value={subject} onChange={(e) => filter(e.target.value)}>
            <option value="">All</option>
            {[...new Set(all.map((g) => g.quiz.subject).filter(Boolean))].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Quarter
          <select value={quarter} onChange={(e) => term(e.target.value)}>
            <option value="">All</option>
            {[...new Set(all.map((g) => g.quiz.quarter).filter(Boolean))].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={since}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          Until
          <input
            type="date"
            value={until}
            onChange={(e) => end(e.target.value)}
          />
        </label>
      </div>
      <p>
        Grades use correct items across quizzes. Absences and ungraded
        activities are excluded. Average retakes use the mean percentage scaled
        to the latest item count.
      </p>
      <Table rows={rows} choose={(i) => pick(roster[i].st)} />
      {profile && (
        <article className="option stack">
          <h2>
            {profile.st.name} · {profile.grade}
          </h2>
          <p>
            Game rank #{roster.indexOf(profile) + 1} · {profile.score} points ·{" "}
            {profile.played.length} sessions · Best streak{" "}
            {Math.max(
              0,
              ...profile.played.flatMap((g) =>
                Object.values(who(g, profile.st.id)!.answers).map(
                  (a) => a.streak,
                ),
              ),
            )}
          </p>
          {profile.played.map((g) => {
            const p = who(g, profile.st.id)!;
            return (
              <div className="line" key={g.code}>
                <CharacterAvatar {...p.look} size={42} />
                {date(g)} · {g.quiz.title} · {percent(correct(p), size(g))} ·{" "}
                {p.score} pts
              </div>
            );
          })}
        </article>
      )}
      <ClassInsights
        below={roster.filter(r => r.ratio < 0.75).map(r => ({ id: r.st.id, label: r.st.name, value: r.grade }))}
        improved={progress}
        monthly={[...new Set([...sessions].sort((a, b) => +new Date(a.created) - +new Date(b.created)).map(month))].map(m => ({
          id: m, label: m, value: average(sessions.filter(g => month(g) === m)),
        }))}
        sections={groups.map(c => ({ id: c.id, label: c.name, value: average(games.filter(g => g.roster.id === c.id)) }))}
      />
    </section>
  );
}
