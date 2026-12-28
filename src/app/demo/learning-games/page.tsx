"use client";
import { useState, useEffect, useRef } from "react";
import { games, huntScore } from "@/lib/learningGames";
import { checkPractice } from "@/lib/classReview";
import { useQuizSounds } from "@/lib/sounds";
import { SoundToggle } from "@/components/SoundToggle";
import { prepare, question, type Question } from "@/classroom/model";
import { Response } from "@/classroom/Question";
import { WordGrid } from "@/classroom/WordSearch";
import "@/classroom/style.css";

const examples = [
  {
    text: "Find three states of matter.",
    key: ["SOLID", "LIQUID", "GAS"],
    wordHint: "Think of ice, water and steam.",
  },
  {
    text: "I have rings and orbit the Sun. Which planet am I?",
    key: ["SATURN"],
    wordHint: "My name starts with S.",
  },
  { text: "Unscramble the name of our home planet.", key: ["EARTH"] },
  {
    text: "Find four matching planet pairs.",
    key: ["Mars", "Venus", "Earth", "Jupiter"],
  },
];

export default function Practice() {
  const [q, questionFor] = useState<Question>();
  const [seconds, choose] = useState(45);
  const [left, tick] = useState(0);
  const [score, result] = useState<number>();
  const [round, next] = useState(0);
  const end = useRef(0);
  const audio = useQuizSounds();
  const { play } = audio;
  function start(i: number) {
    questionFor(
      prepare({
        ...question(games[i]),
        ...examples[i],
        difficulty: "Easy",
        seconds,
      }),
    );
    end.current = Date.now() + seconds * 1000;
    tick(seconds * 1000);
    result(undefined);
    next((r) => r + 1);
    void play("start");
  }
  useEffect(() => {
    if (!q || score !== undefined) return;
    const timer = setInterval(() => {
      const ms = Math.max(0, end.current - Date.now());
      tick(ms);
      if (!ms) {
        result(0);
        void play("finish");
        clearInterval(timer);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [q, score, play]);
  return (
    <main className="desk stack">
      <nav className="line">
        <a href="/demos">← Demos</a>
        <small>Practice · No grades saved</small>
      </nav>
      <section className="sheet stack">
        <h1>Learning games</h1>
        <SoundToggle
          audio={audio}
          phase={q && score === undefined ? "question" : "off"}
        />
        {(!q || score !== undefined) && (
          <>
            <label>
              Round time
              <select value={seconds} onChange={(e) => choose(+e.target.value)}>
                {[15, 30, 45, 60, 90].map((n) => (
                  <option value={n} key={n}>
                    {n} seconds
                  </option>
                ))}
              </select>
            </label>
            <div className="game-menu">
              {games.map((title, i) => (
                <button type="button" key={title} onClick={() => start(i)}>
                  <strong>{title}</strong>
                  <small>
                    {
                      [
                        "Trace as many words as you can",
                        "Solve a clue letter by letter",
                        "Put the tiles in order",
                        "Flip cards to find pairs",
                      ][i]
                    }
                  </small>
                </button>
              ))}
            </div>
          </>
        )}
        {q &&
          (score === undefined ? (
            <>
              <div className="game-label">
                <button type="button" onClick={() => questionFor(undefined)}>
                  Change game
                </button>
                <b>{Math.ceil(left / 1000)}s left</b>
              </div>
              <progress
                value={left}
                max={seconds * 1000}
                style={{ width: "100%" }}
              />
              <Response
                key={round}
                q={q}
                play={play}
                left={left}
                send={(v) => {
                  const full = checkPractice(q, v);
                  const points =
                    Date.now() >= end.current
                      ? 0
                      : full
                        ? 1000
                        : q.kind === "Speed Hunt"
                          ? huntScore(q.key, v, 1000)
                          : 0;
                  result(points);
                  void play(points ? "correct" : "wrong");
                }}
              />
            </>
          ) : (
            <>
              <h2 role="status">
                {!left
                  ? "Time’s up"
                  : score === 1000
                    ? "Correct!"
                    : score
                      ? "Partial credit"
                      : "Try again"}{" "}
                · {score} points
              </h2>
              <p>{q.text}</p>
              <strong>{q.key.join(" · ")}</strong>
              {q.grid && <WordGrid speed board={q.grid} selected={q.key} />}
            </>
          ))}
      </section>
    </main>
  );
}
