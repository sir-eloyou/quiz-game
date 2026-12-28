"use client";
import { useState, useMemo } from "react";
import type { Game } from "./model";
import { earlierGame, compareGames } from "@/lib/quizProgress";
import "./quiz-progress.css";
function percent(n: number, total: number) {
  return +((n * 100) / total).toFixed(1);
}
function delta(n: number) {
  return (n > 0 ? "+" : "") + n;
}
export function QuizProgress({ game, games }: { game: Game; games: Game[] }) {
  const source = game.quiz.followUpSource;
  const choices = useMemo(
    () =>
      games
        .filter((g) => earlierGame(g, game))
        .sort((a, b) => Date.parse(b.created) - Date.parse(a.created)),
    [game, games],
  );
  const linked = choices.find(
    (g) => g.code === source?.code && g.created === source.created,
  );
  const [override, choose] = useState<string>();
  const [students, show] = useState(false);
  const first = choices.find((g) => g.code === (override ?? linked?.code));
  const result = useMemo(
    () => first && compareGames(first, game),
    [first, game],
  );
  if (game.phase !== "finished" || (!choices.length && !source)) return null;
  const gain = result ? percent(result.after - result.before, result.total) : 0;
  return (
    <section
      className="sheet stack quiz-progress"
      aria-label="Follow-up progress"
    >
      <div>
        <small>CLASS ACCURACY</small>
        <h2>Follow-up progress</h2>
      </div>
      {source && !linked && !override && (
        <p>The original report is unavailable for this class.</p>
      )}
      {choices.length > 0 && (
        <label>
          Compare with
          <select
            value={first?.code ?? ""}
            onChange={(e) => {
              choose(e.target.value);
              show(false);
            }}
          >
            <option value="">Choose an earlier game</option>
            {choices.map((g) => (
              <option value={g.code} key={g.code}>
                {g.quiz.title} · {new Date(g.created).toLocaleDateString()} ·{" "}
                {g.code}
                {g.archived ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {first &&
        (!result ? (
          <p role="status">
            No comparison available. Both games need the same students and at
            least one unchanged graded question.
          </p>
        ) : (
          <>
            <div className="progress-summary" role="status">
              <strong data-direction={Math.sign(gain)}>
                {delta(gain)} percentage{" "}
                {Math.abs(gain) === 1 ? "point" : "points"}
              </strong>
              {(["before", "after"] as const).map((k) => (
                <div key={k}>
                  <span>{k === "before" ? "Before" : "Now"}</span>
                  <progress
                    aria-label={k}
                    max={result.total}
                    value={result[k]}
                  />
                  <b>{percent(result[k], result.total)}%</b>
                </div>
              ))}
            </div>
            <p>
              {result.students.length} of {game.players.length} players ·{" "}
              {result.items.length} of {game.quiz.questions.length} questions
              matched. Only shared student IDs and unchanged, unique graded
              questions count. Unanswered items count as missed.
            </p>
            <div className="line">
              <button
                type="button"
                aria-pressed={!students}
                onClick={() => show(false)}
              >
                By question
              </button>
              <button
                type="button"
                aria-pressed={students}
                onClick={() => show(true)}
              >
                By student
              </button>
            </div>
            <div className="progress-rows">
              {students
                ? result.students.map((s) => (
                    <div key={s.id}>
                      <span>
                        {s.name} · {s.id}
                      </span>
                      <b>
                        {s.before}/{result.items.length} → {s.after}/
                        {result.items.length}
                      </b>
                    </div>
                  ))
                : [...result.items]
                    .sort((a, b) => a.after - b.after)
                    .map((q) => (
                      <div key={q.i}>
                        <span>
                          Q{q.i + 1} · {q.text}
                        </span>
                        <b>
                          {q.before}/{result.students.length} → {q.after}/
                          {result.students.length}
                        </b>
                      </div>
                    ))}
            </div>
            <small>Correct answers · Before → Now</small>
          </>
        ))}
    </section>
  );
}
