"use client";
import {PracticeDisplay} from "@/components/tv/Share";
import { useState } from "react";
import { prepare, question, type Question } from "@/classroom/model";
import { Response } from "@/classroom/Question";
import { WordGrid } from "@/classroom/WordSearch";
import { checkPractice } from "@/lib/classReview";
import { standaloneWordCard } from "@/lib/scriptureDemo";
import "@/classroom/style.css";
export default function WordDemo() {
  const [q, set] = useState<Question>(),
    [level, choose] = useState("Easy"),
    [result, show] = useState<boolean>(),
    [round, next] = useState(0);
  function play(i: number) {
    const card=standaloneWordCard(i===1,Math.floor(Math.random()*4294967296));
    set(
      prepare({
        ...question("Word search"),
        text:card.prompt,
        key:[...card.answers],
        distractors:[...card.extras!],
        wordHint:card.hint,
        note:card.explanation+" · "+card.reference,
        difficulty: level,
      }),
    );
    next(round + 1);
    show(undefined);
  }
  return (
    <main className="desk stack">
      <nav className="line">
        <a href="/demos">← Demos</a>
        <small>Practice · No grades saved</small>
      </nav>
      <section className="sheet stack">
        <h1>Word Search</h1>
        <label>
          Grid for the next puzzle
          <select value={level} onChange={(e) => choose(e.target.value)}>
            {["Easy", "Medium", "Hard", "Expert"].map((v, i) => (
              <option key={v} value={v}>
                {v} · {6 + i * 2} × {6 + i * 2}
              </option>
            ))}
          </select>
        </label>
        <div className="line">
          <button onClick={() => play(0)}>Find the Answer</button>
          <button onClick={() => play(1)}>Word Hunt</button>
        </div>
        {q &&
          q.grid &&
          (result === undefined ? (
            <Response
              key={round}
              q={q}
              send={(v) => show(checkPractice(q, v))}
            />
          ) : (
            <>
              <h2 role="status">
                {result ? "Correct!" : "Let’s review"} · {q.key.join(" · ")}
              </h2>
              <PracticeDisplay score={result?"Correct!":"Try again"}/>
              <WordGrid board={q.grid} selected={q.key} />
              <p>{q.note}</p>
              <button
                className="primary"
                onClick={() => play(q.key.length === 1 ? 0 : 1)}
              >
                New grid
              </button>
            </>
          ))}
      </section>
    </main>
  );
}
