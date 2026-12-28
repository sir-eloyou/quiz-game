import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFollowUp,
  missedQuestions,
  editableQuestion,
} from "../src/lib/followUp.ts";
const q = {
  kind: "Multiple choice",
  options: [{ id: "a", text: "Mars" }],
  key: ["a"],
  note: "Oxides",
  text: "Planet",
};
const game = {
  phase: "finished",
  quiz: {
    id: "old",
    title: "Science",
    questions: [
      q,
      { kind: "Poll" },
      { kind: "Word cloud" },
      { ...q, skipped: true },
      q,
      q,
    ],
  },
  players: [
    {
      student: "private",
      answers: { 0: { correct: true }, 4: { correct: true } },
    },
    { answers: { 4: { correct: true } } },
  ],
};
test("Missed and unanswered questions first, excluding perfect, skipped and ungraded", () => {
  assert.deepEqual(
    missedQuestions(game).map((t) => t.i),
    [5, 0],
  );
  assert.deepEqual(missedQuestions({ ...game, phase: "open" }), []);
  assert.deepEqual(missedQuestions({ ...game, players: [] }), []);
  assert.throws(() => buildFollowUp(game, [1, 2, 3, 4]));
});
test("Follow-ups have fresh IDs, editable copies and no player data", () => {
  const draft = buildFollowUp(game, [0, 0, 2]);
  assert.notEqual(draft.id, game.quiz.id);
  assert.equal(draft.questions.length, 1);
  assert.equal(draft.speed, false);
  assert.equal(draft.bonus, false);
  assert.ok(!JSON.stringify(draft).includes("private"));
  draft.questions[0].options[0].text = "Edited";
  assert.equal(q.options[0].text, "Mars");
});
test("Restore puzzle order, matching values and original photo paths", () => {
  const puzzle = editableQuestion({
    ...q,
    kind: "Puzzle",
    options: [
      { id: "b" },
      { id: "a", image: "https://temporary", path: "owner/item" },
    ],
    key: ["a", "b"],
    path: "owner/q",
    image: "https://temporary",
  });
  assert.equal(puzzle.options[0].id, "a");
  assert.equal(puzzle.options[0].image, "owner/item");
  assert.equal(puzzle.image, "owner/q");
  assert.equal(
    editableQuestion({
      ...q,
      kind: "Matching",
      bank: ["planet"],
      key: ["planet"],
    }).options[0].match,
    "planet",
  );
});
