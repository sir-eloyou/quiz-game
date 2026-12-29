"use client";
import { ResultStats } from "./ResultStats";
import { useMemo, useState } from "react";
import { analyze, breakdown, reviewQuiz, type summarize } from "./analytics";
import { describe, type Game, type Group, type Quiz } from "./model";
import { download } from "./Reports";

const pct = (n: number | null) =>
  n === null ? "—" : +(100 * n).toFixed(1) + "%";
const date = (g: Game) =>
  new Date(g.created).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
type Round = ReturnType<typeof summarize>;
type Edit = (q: Quiz, group: string) => void;

function Detail({ round, edit }: { round: Round; edit?: Edit }) {
  const { game, accuracy } = round;
  const { rows, absent } = useMemo(() => breakdown(round), [round]);
  const weak = rows
    .filter((r) => r.accuracy !== null && r.accuracy < 0.75)
    .map((r) => r.i);
  const [chosen, choose] = useState(weak),
    [preview, show] = useState<Quiz>(),
    [error, warn] = useState("");
  function select(next: number[]) {
    choose(next);
    show(undefined);
  }
  async function exportItems(excel: boolean) {
    warn("");
    try {
      await download(
        [
          [
            "Quiz",
            "Date",
            "Question number",
            "Prompt",
            "Type",
            "Correct",
            "Incorrect",
            "Unanswered",
            "Accuracy",
          ],
          ...rows.map((r) => [
            game.quiz.title,
            date(game),
            r.i + 1,
            r.q.text,
            r.q.kind,
            r.correct,
            r.wrong.length,
            r.blank.length,
            pct(r.accuracy),
          ]),
        ],
        excel,
        "question-analysis",
      );
    } catch {
      warn("Export failed. Try again or use CSV.");
    }
  }
  return (
    <section className="sheet stack analysis-items">
      <div className="line">
        <div className="grow">
          <small>
            {date(game)} · {game.roster.name} · {game.quiz.subject || "General"}
          </small>
          <h2>{game.quiz.title}</h2>
        </div>

      </div>
      <ResultStats game={game}/>
      <div className="line">
        {!!absent.length && (
          <details>
            <summary>Absent ({absent.length})</summary>
            <p className="absent-names" tabIndex={0}>{absent.map((s) => s.name).join(", ")}</p>
          </details>
        )}
      </div>
      {!game.players.length ? (
        <p>No students joined this session.</p>
      ) : !rows.length ? (
        <p>This session has no graded questions.</p>
      ) : (
        <>
          <div className="line analysis-actions">
            <h3>Question analysis</h3>
            <button onClick={() => exportItems(false)}>CSV</button>
            <button onClick={() => exportItems(true)}>Excel</button>
            <button onClick={() => window.print()}>Print</button>
          </div>
          {error && <p role="alert">{error}</p>}
          <p>
            Lowest accuracy first. Open a question to see who missed it.
            Questions below 75% are selected for review by default.
          </p>
          <div className="review-tools line noPrint">
            <button onClick={() => select(weak)}>
              Below 75% ({weak.length})
            </button>
            <button onClick={() => select([])}>Clear</button>
            <button
              className="primary"
              disabled={!chosen.length}
              onClick={() => {
                const quiz = reviewQuiz(game.quiz, chosen);
                if (edit) edit(quiz, game.roster.id);
                else show(quiz);
              }}
            >
              {edit ? "Create review quiz" : "Preview review quiz"} (
              {chosen.length})
            </button>
          </div>
          {preview && (
            <article className="option stack">
              <h3>{preview.title}</h3>
              <small>Sample only · Nothing saved</small>
              {preview.questions.map((q, i) => (
                <p key={i}>
                  {i + 1}. {q.text}
                </p>
              ))}
              <button onClick={() => show(undefined)}>Close preview</button>
            </article>
          )}
          {rows.map(({ i, q, correct, wrong, blank, accuracy }) => (
            <div className="analysis-row" key={i}>
              <input
                type="checkbox"
                className="noPrint"
                aria-label={"Review question " + (i + 1)}
                checked={chosen.includes(i)}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...chosen, i]
                      : chosen.filter((n) => n !== i),
                  )
                }
              />
              <details>
                <summary>
                  <span className="question-text">
                    Q{i + 1} · {q.text}
                  </span>
                  <strong
                    className={
                      accuracy !== null && accuracy < 0.75 ? "gold" : ""
                    }
                  >
                    {pct(accuracy)}
                  </strong>
                </summary>
                <div className="response-detail">
                  <small>{q.kind} · Correct answer</small>
                  <p>{describe(q, q.key)}</p>
                  {wrong.length > 0 && (
                    <p>
                      <b>Incorrect</b> · {wrong.join(", ")}
                    </p>
                  )}
                  {blank.length > 0 && (
                    <p>
                      <b>No response</b> · {blank.join(", ")}
                    </p>
                  )}
                  {!wrong.length && !blank.length && (
                    <p>Everyone answered correctly.</p>
                  )}
                </div>
              </details>
              <div className="item-counts">
                <div className="distribution" aria-hidden>
                  {[correct, wrong.length, blank.length].map((n, k) => (
                    <i
                      key={k}
                      style={{ width: (100 * n) / game.players.length + "%" }}
                    />
                  ))}
                </div>
                <small>
                  {correct} correct · {wrong.length} incorrect · {blank.length}{" "}
                  unanswered
                </small>
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

export function Insights({
  games,
  groups,
  initial,
  onClass,
  edit,
}: {
  games: Game[];
  groups: Group[];
  initial: string;
  onClass?: (id:string)=>void;
  edit?: Edit;
}) {
  const [group, setGroup] = useState(initial),
    [subject, setSubject] = useState(""),
    [quarter, setQuarter] = useState(""),
    [selected, pick] = useState("");
  const active =
    group || groups.find((c) => !c.archived)?.id || groups[0]?.id || "";
  const { rounds, correct, total, seats, present } = useMemo(
    () => analyze(games, active, subject, quarter),
    [games, active, subject, quarter],
  );
  const current = rounds.find((r) => r.game.code === selected) ?? rounds[0];
  const chart = rounds
    .filter((r) => r.accuracy !== null)
    .slice(0, 8)
    .reverse();
  const available = games.filter(
    (g) => g.phase === "finished" && !g.archived && g.roster.id === active,
  );
  return (
    <div className="insights stack">
      <section className="sheet stack">
        <h2>Class analytics</h2>
        <div className="insight-filters">
          <label>
            Class
            <select
              value={active}
              onChange={(e) => {
                setGroup(e.target.value);
                onClass?.(e.target.value);
                setSubject("");
                setQuarter("");
                pick("");
              }}
            >
              {groups.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name}
                  {g.archived ? " (archived)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                pick("");
              }}
            >
              <option value="">All subjects</option>
              {[
                ...new Set(
                  available.map((g) => g.quiz.subject).filter(Boolean),
                ),
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Quarter
            <select
              value={quarter}
              onChange={(e) => {
                setQuarter(e.target.value);
                pick("");
              }}
            >
              <option value="">All quarters</option>
              {[
                ...new Set(
                  available.map((g) => g.quiz.quarter).filter(Boolean),
                ),
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        {!current ? (
          <p>
            {!groups.length
              ? "Create a class and host a quiz to see your results."
              : "No completed games match these filters."}
          </p>
        ) : (
          <>
            <div className="stats">
              {[
                [rounds.length, "Games"],
                [pct(seats ? present / seats : null), "Attendance"],
                [pct(total ? correct / total : null), "Accuracy"],
                [total - correct, "Missed answers"],
              ].map(([n, k]) => (
                <div key={k}>
                  <b>{n}</b>
                  <small>{k}</small>
                </div>
              ))}
            </div>
            <small>
              All completed attempts, including retakes. Accuracy counts
              unanswered graded items as missed. Absences, skipped questions,
              polls and word clouds don’t affect accuracy.
            </small>
            {!!chart.length && (
              <>
                <div className="line">
                  <h3>Accuracy by game</h3>
                  <small>
                    Latest {chart.length} graded games · Oldest first
                  </small>
                </div>
                <div className="insight-chart">
                  {chart.map(({ game, accuracy }, i) => (
                    <button
                      key={game.code}
                      aria-pressed={game.code === current.game.code}
                      aria-label={
                        game.quiz.title +
                        " · " +
                        date(game) +
                        " · " +
                        pct(accuracy)
                      }
                      title={game.quiz.title + " · " + date(game)}
                      onClick={() => pick(game.code)}
                    >
                      <b>{Math.round(accuracy! * 100)}%</b>
                      <i style={{ height: Math.max(3, accuracy! * 110) }} />
                      <small>{i + 1}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
            <label className="insight-session">
              Inspect game
              <select
                value={current.game.code}
                onChange={(e) => pick(e.target.value)}
              >
                {rounds.map(({ game }) => (
                  <option key={game.code} value={game.code}>
                    {date(game)} · {game.code}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </section>
      {current && (
        <Detail key={current.game.code} round={current} edit={edit} />
      )}
    </div>
  );
}
