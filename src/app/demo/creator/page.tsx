"use client";
import { DEFAULT_LOOK } from "@/lib/characters";
import { useState } from "react";
import { QuizProgress } from "@/classroom/QuizProgress";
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
function demoGame(): Game {
  const questions = practiceSet().map((q, i) => ({
    ...q,
    difficulty: ["Easy", "Medium", "Hard", "Medium", "Easy"][i],
  }));
  return {
    phase: "finished",
    code: "BASE",
    created: "2026-01-10T09:00:00Z",
    roster: { id: "demo", name: "Science", students: [] },
    archived: false,
    quiz: { ...samples[0], questions },
    players: Array.from({ length: 10 }, (_, i) => ({
      student: String(i + 1),
      id: String(i + 1),
      score: 0,
      streak: 0,
      look: DEFAULT_LOOK,
      name: "Player " + (i + 1),
      answers: Object.fromEntries(
        [9, 6, 3, 5, 10].map((hits, n) => [
          n,
          { correct: i < hits, value: [], ms: 0, points: 0, streak: 0 },
        ]),
      ),
    })),
  };
}
export default function Demo() {
  const [game] = useState(demoGame);
  const [retry] = useState<Game>(() => ({
    ...game,
    code: "RETRY",
    created: "2026-01-12T09:00:00Z",
    quiz: {
      ...game.quiz,
      followUpSource: { code: game.code, created: game.created },
      questions: game.quiz.questions.slice(2, 4),
    },
    players: game.players.map((p, i) => ({
      ...p,
      answers: {
        0: { ...p.answers[2], correct: i < 8 },
        1: { ...p.answers[3], correct: i < 6 },
      },
    })),
  }));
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
      <details className="sheet follow-up">
        <summary>
          Compare sample results{" "}
          <small>See progress after a follow-up quiz</small>
        </summary>
        <QuizProgress game={retry} games={[game, retry]} />
      </details>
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
