import { challenges, questProgress } from "@/lib/challenges";
import type { State } from "./model";
import "./challenges.css";

const names = {
  standard: "Standard",
  remix: "Round Remix",
  survival: "Survival",
  quest: "Story",
};
const shortRules = {
  standard: "Normal scoring.",
  remix: "Bonus rounds · Final 2×",
  survival: "3 lives · Answer correctly to revive",
  quest: "Work together to rescue the lighthouse",
};
const rules = {
  standard: "Normal scoring. No extra powers or bonuses.",
  remix:
    "Mystery bonuses, double points and comeback rounds rotate. The last graded question is worth 2×.",
  survival:
    "Start with 3 lives. A miss or timeout costs one. At zero, answer correctly to return with one life. Scoring resumes next round.",
  quest:
    "Help the class rescue the lighthouse. Every correct answer deals damage. Reach 60% together to clear every chapter.",
};
const bonuses = {
  final: "Final showdown · 2× points",
  double: "Double points · 2×",
  mystery50: "Mystery round · +50 for correct answers",
  mystery100: "Mystery round · +100 for correct answers",
  comeback:
    "Comeback · +250 for a correct answer if you started behind the leader",
};
const chapters = [
  ["Briar Gate", "Defeat the vine beast blocking the trail."],
  ["Echo Bridge", "Drive the stone guardian back."],
  ["Storm Beacon", "Defeat the storm keeper and relight the coast."],
];
export function ChallengePanel({
  s,
  busy,
  choose,
}: {
  s: State;
  busy?: boolean;
  choose?: (n: number) => void;
}) {
  const mode = s.challenge ?? "standard";
  if (s.phase === "lobby")
    return (
      <section className="challenge-choice" aria-label="Classic challenge">
        <h3>Challenge</h3>
        {s.host ? (
          <div className="challenge-list">
            {challenges.map((key, i) => (
              <button
                type="button"
                key={key}
                aria-pressed={mode === key}
                disabled={busy}
                onClick={() => choose?.(i)}
              >
                {names[key]}
              </button>
            ))}
          </div>
        ) : (
          <strong>{names[mode]}</strong>
        )}
        <p>{shortRules[mode]}</p>
        <details className="challenge-details">
          <summary>Rules</summary>
          <p>{rules[mode]}</p>
          {mode !== "standard" && <small>
            One power per question, each once per game.{" "}
            {s.speedScoring && "Freeze locks speed points without changing the timer. "}
            Final graded question · 2× points. Accuracy grades stay unchanged.
          </small>}
        </details>
      </section>
    );
  const finished = s.phase === "finished";
  const bonus = !finished && !s.q?.skipped && s.roundBonus;
  const seat = s.board.find((p) => p.id === s.mine);
  const alive = s.board.filter((p) => (p.lives ?? 3) > 0);
  const hits = s.board.reduce((n, p) => n + (p.hits || 0), 0);
  const { cleared, count, next, goal } = questProgress(
    s.board.length,
    s.gradedTotal ?? s.total,
    hits,
  );
  const chapter =
    chapters[count === 1 ? 2 : count === 2 && cleared === 1 ? 2 : cleared] ??
    chapters[2];
  return (
    <section
      className="challenge-stage"
      aria-label="Challenge progress"
      data-final={bonus === "final"}
    >
      <div className="challenge-copy">
        <small>
          {names[mode]} · {finished ? "Results" : "Round " + (s.idx + 1)}
        </small>
        {bonus && <h2 key={s.idx}>{bonuses[bonus]}</h2>}
        {s.q?.skipped && !finished && (
          <strong>Skipped · No challenge changes</strong>
        )}
        {mode === "survival" && (
          <>
            <strong>
              {seat
                ? seat.lives
                  ? "♥".repeat(seat.lives) + " · " + seat.lives + (seat.lives === 1 ? " life" : " lives")
                  : finished
                    ? "Out of lives"
                    : "Revive with your next correct answer"
                : alive.length + " / " + s.board.length + " still standing"}
            </strong>
            {!seat && (
              <div className="life-strip">
                {[3, 2, 1, 0].map((n) => (
                  <span key={n}>
                    {n ? n + " ♥" : finished ? "Out" : "Reviving"} ·{" "}
                    {s.board.filter((p) => p.lives === n).length}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
        {mode === "quest" && (
          <>
            <strong>
              {!goal
                ? "No graded rounds"
                : cleared === count
                  ? "Victory · The lighthouse shines again"
                  : finished
                    ? "Quest incomplete · " +
                      cleared +
                      " of " +
                      count +
                      " chapters cleared"
                    : "Chapter " +
                      (cleared + 1) +
                      " / " +
                      count +
                      " · " +
                      chapter[0]}
            </strong>
            {goal > 0 && (
              <>
                <p>
                  {!finished && cleared < count && chapter[1] + " "}
                  {hits} correct ·{" "}
                  {cleared < count
                    ? next - hits + " to clear this chapter"
                    : "All chapters unlocked"}
                </p>
                <progress
                  aria-label="Class quest progress"
                  value={Math.min(hits, goal)}
                  max={goal}
                />
              </>
            )}
          </>
        )}
        {mode === "remix" && finished && (
          <strong>Remix complete · Bonuses included in standings</strong>
        )}
      </div>
      {mode === "quest" && (
        <svg className="quest-beacon" viewBox="0 0 120 100" aria-hidden="true">
          <circle cx="60" cy="49" r="44" fill="#173457" />
          <path
            fill={cleared === count ? "#ffe275" : "#546891"}
            d="M53 26 1 10v33l52-10zm14 0 52-16v33L67 33z"
          />
          <path fill="#adc6e5" d="M51 36h18l9 53H42z" />
          <path
            fill="#ff8466"
            d="m48 54 24-9 2 13-28 10zm-5 28 33-12 2 13-17 6H42zM41 23 60 6l19 17z"
          />
          <path fill="#ffdc74" d="M51 24h18v12H51z" />
          {cleared < count && (
            <g className="quest-guard" key={cleared}>
              <path fill={chapter === chapters[0] ? "#5ae1b6" : chapter === chapters[1] ? "#b4b5df" : "#ea8cff"}
                stroke="#181735" strokeWidth="3"
                d="M14 82Q5 68 19 54L13 36 34 48Q42 45 50 48L70 36 64 55Q78 69 67 82Q42 97 14 82Z" />
              <path fill="#181735" d="M19 58L37 64Q26 77 19 58M62 58L44 64Q55 77 62 58M31 80Q41 66 51 80Z"/>
            </g>
          )}
          <path
            d="M6 92q13-7 26 0t26 0 26 0 26 0"
            fill="none"
            stroke="#74f1d3"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </svg>
      )}
    </section>
  );
}
