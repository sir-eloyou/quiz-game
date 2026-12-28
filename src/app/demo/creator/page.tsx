"use client";
import { useState } from "react";
import { FollowUp } from "@/classroom/FollowUp";
import { practiceSet } from "@/classroom/demo";
import Smart from "@/classroom/Smart";
import {
  describe,
  type Question,
  type Quiz,
  type Game,
} from "@/classroom/model";
import "@/classroom/style.css";
const samples: Quiz[] = [
  {
    id: "sample",
    title: "Science sampler",
    grade: "6",
    subject: "Science",
    quarter: "",
    speed: true,
    bonus: false,
    mix: false,
    shuffle: false,
    questions: [
      {
        kind: "Type answer",
        text: "Which planet is closest to the Sun?",
        difficulty: "Easy",
        note: "Mercury follows the innermost orbit.",
        key: ["Mercury"],
        options: [],
        points: 1000,
        seconds: 30,
      },
    ],
  },
];
function demoGame() {
  const questions = practiceSet().map((q, i) => ({
    ...q,
    difficulty: ["Easy", "Medium", "Hard", "Medium", "Easy"][i],
  }));
  return {
    phase: "finished",
    quiz: { ...samples[0], questions },
    players: Array.from({ length: 10 }, (_, i) => ({
      answers: Object.fromEntries(
        [9, 6, 3, 5, 10].map((hits, n) => [n, { correct: i < hits }]),
      ),
    })),
  } as Game;
}
export default function Demo() {
  const [game] = useState(demoGame);
  const [list, set] = useState<Question[]>([]);
  return (
    <main className="desk stack">
      <nav className="line">
        <a href="/demo">← Classroom demo</a>
        <a href="/classroom" className="ml-auto">
          Teacher desk →
        </a>
      </nav>
      <small>
        Demo · Your lesson stays on this device. Drafts disappear on refresh.
      </small>
      <FollowUp
        game={game}
        create={(q) => set((prev) => [...prev, ...q.questions])}
        demo
      />
      <Smart
        library={[...samples, game.quiz]}
        existing={list}
        grade="Grade 6"
        demo
        append={(q) => set([...list, ...q])}
      />
      {!!list.length && (
        <section className="sheet stack">
          <h2>Practice quiz · {list.length}</h2>
          {list.map((q, i) => (
            <details key={i}>
              <summary>
                {i + 1}. {q.text}
              </summary>
              <b>{describe(q, q.key)}</b>
              <p>{q.note}</p>
            </details>
          ))}
        </section>
      )}
    </main>
  );
}
