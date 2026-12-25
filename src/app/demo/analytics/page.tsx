import Link from "next/link";
import { Insights } from "@/classroom/Insights";
import type { Game, Group, Question, Answer } from "@/classroom/model";
import { DEFAULT_LOOK } from "@/lib/characters";
import "@/classroom/style.css";
import "@/classroom/insights.css";

const sets = [
  [
    ["What is 15% of 200?", "30"],
    ["Write 0.25 as a fraction in simplest form.", "1/4"],
    ["What is three quarters of 48?", "36"],
    ["What is 2.5 × 4?", "10"],
    ["What is 40% of 90?", "36"],
  ],
  [
    ["Which planet is known as the Red Planet?", "Mars"],
    ["What force keeps Earth in orbit around the Sun?", "Gravity"],
    ["What is the closest star to Earth?", "The Sun"],
    ["Which planet is largest in our solar system?", "Jupiter"],
    ["Which planet is closest to the Sun?", "Mercury"],
  ],
];
const groups: Group[] = ["Orion", "Lyra"].map((id, i) => ({
  id,
  name: "Grade 6 · " + id,
  students: (i
    ? "Eli Max Lia Jay Cora Dani Bea Arlo Tori Sam Miki Kai"
    : "Ari Mia Theo Zoe Nia Leo Lou Ava Ben Carlo Kim Nico"
  )
    .split(" ")
    .map((name, n) => ({ id: String(n), name })),
}));
function session(group: Group, n: number): Game {
  const subject = n % 2 ? "Science" : "Math";
  const questions: Question[] = sets[n % 2].map(([text, key]) => ({
    text,
    key: [key],
    kind: "Type answer",
    seconds: 30,
    points: 1000,
    options: [],
    note: "",
  }));
  const code = group.id + "-" + (n + 1);
  return {
    code,
    phase: "finished",
    created: new Date(Date.UTC(2026, 9, 5 + n * 5, 8)).toISOString(),
    roster: group,
    archived: false,
    quiz: {
      id: subject,
      title:
        (n % 2 ? "Solar system" : "Fractions and percentages") +
        " · Round " +
        (Math.floor(n / 2) + 1),
      grade: "6",
      subject,
      quarter: n < 4 ? "Q1" : "Q2",
      questions,
      bonus: false,
      speed: false,
      mix: false,
      shuffle: false,
    },
    players: group.students.slice(n % 3).map((s, i) => {
      const answers: Record<number, Answer> = {};
      let score = 0;
      questions.forEach((q, j) => {
        const value = (i * 7 + j * 3 + n + (group.id === "Lyra" ? 4 : 0)) % 13;
        if (value === 12) return;
        const correct =
          value < [4, 8, 6, 9, 5][j] + [0, 2, -1, 1, 3, 1, 2, 4, 2][n];
        const points = correct ? 1000 : 0;
        score += points;
        answers[j] = {
          correct,
          points,
          ms: 5200,
          streak: 0,
          value: correct ? q.key : ["Other"],
        };
      });
      return {
        id: s.id,
        student: s.id,
        name: s.name,
        look: DEFAULT_LOOK,
        score,
        streak: 0,
        answers,
      };
    }),
  };
}
export default function SampleAnalytics() {
  const games = groups.flatMap((group) =>
    Array.from({ length: 9 }, (_, n) => session(group, n)),
  );
  return (
    <main className="desk stack">
      <nav className="line noPrint">
        <Link href="/demo">← Classroom demo</Link>
        <Link className="ml-auto" href="/classroom">
          Teacher desk →
        </Link>
      </nav>
      <strong className="gold">Demo · Fictional classes and scores</strong>
      <Insights games={games} groups={groups} initial={groups[0].id} />
    </main>
  );
}
