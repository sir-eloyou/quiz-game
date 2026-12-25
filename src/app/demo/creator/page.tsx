"use client";
import { useState } from "react";
import Smart from "@/classroom/Smart";
import { describe, type Question, type Quiz } from "@/classroom/model";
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
        note: "Mercury follows the innermost orbit.",
        key: ["Mercury"],
        options: [],
        points: 1000,
        seconds: 30,
      },
    ],
  },
];
export default function Demo() {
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
      <Smart
        library={samples}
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
