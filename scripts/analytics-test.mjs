import assert from "node:assert/strict";
import { analyze, breakdown, reviewQuiz } from "../src/classroom/analytics.ts";
const game = {
  phase: "finished",
  created: "2026-10-01",
  roster: {
    id: "a",
    students: [
      { id: "1", name: "A" },
      { id: "2", name: "B" },
      { id: "3", name: "C" },
    ],
  },
  quiz: {
    id: "original",
    title: "Fractions",
    subject: "Math",
    quarter: "Q1",
    teamCount: 2,
    questions: [
      {
        kind: "Puzzle",
        key: ["y", "x"],
        options: [{ id: "x" }, { id: "y", path: "file", image: "signed-url" }],
      },
      { kind: "Poll" },
      { kind: "Word cloud" },
      { kind: "Multiple choice", skipped: true },
      {
        kind: "Multiple choice",
        options: [],
        image: "signed-url",
        path: "original-file",
      },
    ],
  },
  players: [
    {
      student: "1",
      answers: {
        0: { correct: true },
        1: { correct: null },
        3: { correct: true },
        4: { correct: false },
      },
    },
    { student: "2", answers: { 0: { correct: false } } },
  ],
};
const again = {
  ...game,
  created: "2026-11-01",
  players: game.players.slice(0, 1),
};
const all = [
  game,
  again,
  { ...game, phase: "open" },
  { ...game, archived: true },
];
const summary = analyze(all, "a", "Math", "Q1");
assert.equal(summary.rounds[0].game, again);
assert.deepEqual(
  [summary.correct, summary.total, summary.present, summary.seats],
  [2, 6, 3, 6],
);
for (const filters of [
  ["b", "", ""],
  ["a", "Science", ""],
  ["a", "", "Q2"],
])
  assert.equal(analyze(all, ...filters).rounds.length, 0);
const { rows, absent } = breakdown(summary.rounds[1]);
assert.deepEqual(
  rows.map((r) => r.i),
  [4, 0],
);
assert.deepEqual(rows[0].wrong, ["A"]);
assert.deepEqual(rows[0].blank, ["B"]);
assert.deepEqual(absent, [{ id: "3", name: "C" }]);
const empty = analyze([{ ...game, players: [] }], "a", "", "");
assert.equal(empty.rounds[0].accuracy, null);
assert.ok(breakdown(empty.rounds[0]).rows.every((r) => r.accuracy === null));
const review = reviewQuiz(game.quiz, [0, 1, 2, 3, 4]);
assert.notEqual(review.id, game.quiz.id);
assert.equal(review.questions.length, 2);
assert.equal(review.teamCount, undefined);
assert.deepEqual(review.questions[0].options[0], { id: "y", image: "file" });
assert.equal(review.questions[1].image, "original-file");
assert.equal(game.quiz.questions[0].options[0].id, "x");
assert.throws(() => reviewQuiz(game.quiz, [1, 2, 3]));
console.log(
  "Analytics passed: filters, retakes, weighted scores, attendance, exclusions, missed items, image paths and puzzle order.",
);
