"use client";
import { useState, useMemo, useEffect } from "react";
import { gameFields } from "./useGames";
import { db, type Game } from "./model";
import { earlierGame, compareGames } from "@/lib/quizProgress";
import "./quiz-progress.css";
function percent(n: number, total: number) {
  return +((n * 100) / total).toFixed(1);
}
function delta(n: number) {
  return (n > 0 ? "+" : "") + n;
}
type Choice = Pick<Game, "code" | "created" | "archived"> & { title: string };

export function QuizProgress({
  game,
  games,
  ownerId,
}: {
  game: Game;
  games?: Game[];
  ownerId?: string;
}) {
  const [options, setOptions] = useState<Choice[]>();
  const [error, fail] = useState(false);
  useEffect(() => {
    if (
      !ownerId ||
      games ||
      game.phase !== "finished" ||
      !game.roster.id ||
      game.guest_room
    )
      return;
    const controller = new AbortController();
    async function load() {
      const rows: Choice[] = [];
      for (let offset = 0; !controller.signal.aborted; offset += 100) {
        const { data, error } = await db()
          .from("desk_games")
          .select("code,created,archived,title:quiz->>title")
          .eq("owner", ownerId)
          .eq("roster->>id", game.roster.id)
          .eq("phase", "finished")
          .lt("created", game.created)
          .order("created", { ascending: false })
          .order("code", { ascending: false })
          .range(offset, offset + 99)
          .abortSignal(controller.signal);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 100) break;
      }
      if (!controller.signal.aborted) setOptions(rows);
    }
    void load().catch(() => {
      if (!controller.signal.aborted) fail(true);
    });
    return () => controller.abort();
  }, [game, games, ownerId]);
  const source = game.quiz.followUpSource;
  const choices = useMemo(
    () =>
      games
        ? games
            .filter((g) => earlierGame(g, game))
            .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
            .map((g) => ({ ...g, title: g.quiz.title }))
        : (options ?? []),
    [games, game, options],
  );
  const linked = choices.find(
    (g) => g.code === source?.code && g.created === source.created,
  );
  const [override, choose] = useState<string>();
  const [students, show] = useState(false);
  const selected = choices.find((g) => g.code === (override ?? linked?.code));
  const [prior, showPrior] = useState<Game>();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!ownerId || games || !selected) return;
    const controller = new AbortController();
    setMissing(false);
    db()
      .from("desk_games")
      .select(gameFields)
      .eq("owner", ownerId)
      .eq("code", selected.code)
      .eq("created", selected.created)
      .abortSignal(controller.signal)
      .maybeSingle()
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error || !data || !earlierGame(data, game)) setMissing(true);
        else showPrior(data);
      });
    return () => controller.abort();
  }, [games, game, selected, ownerId]);
  const first =
    games?.find((g) => g.code === selected?.code) ??
    (prior && prior.code === selected?.code ? prior : undefined);
  const result = useMemo(
    () => first && compareGames(first, game),
    [first, game],
  );
  if (error) return <p role="alert">Comparison history unavailable.</p>;
  if (!games && !options) return null;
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
            value={selected?.code ?? ""}
            onChange={(e) => {
              choose(e.target.value);
              show(false);
            }}
          >
            <option value="">Choose an earlier game</option>
            {choices.map((g) => (
              <option value={g.code} key={g.code}>
                {g.title} · {new Date(g.created).toLocaleDateString()} ·{" "}
                {g.code}
                {g.archived ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && !first && (
        <p role="status">
          {missing ? "Comparison unavailable." : "Loading comparison…"}
        </p>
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
