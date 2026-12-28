import { test } from "node:test";
import assert from "node:assert/strict";
import { compareGames } from "../src/lib/quizProgress.ts";
import { buildFollowUp } from "../src/lib/followUp.ts";
const a = {
  kind: "Multiple choice",
  text: "Planet",
  options: [
    { id: "a", text: "Mars" },
    { id: "b", text: "Venus" },
  ],
  key: ["a"],
};
const b = { ...a, text: "Moon" };
const player = (student, ...values) => ({
  student,
  name: "same",
  answers: values.map((correct) => ({ correct })),
});
const original = {
  code: "A",
  phase: "finished",
  created: "2026-01-01",
  roster: { id: "group" },
  quiz: { title: "Test", questions: [a, b] },
  players: [player("1", false, true), player("2", true, false)],
};
const retry = {
  ...original,
  code: "B",
  created: "2026-01-02",
  quiz: { questions: [b, { ...a, options: [...a.options].reverse() }] },
  players: [player("1", true, true), player("3", true, true)],
};
test("same participants and reordered questions only", () => {
  const r = compareGames(original, retry);
  assert.deepEqual([r.before, r.after, r.total], [1, 2, 2]);
  assert.deepEqual(
    r.items.map((i) => i.j),
    [1, 0],
  );
  assert.equal(r.students.length, 1);
  assert.equal(buildFollowUp(original, [0]).followUpSource.code, "A");
});
test("ignore edited, ambiguous and skipped content", () => {
  for (const q of [
    { ...a, key: ["b"] },
    { ...a, skipped: true },
    { ...a, text: "Edited" },
    { ...a, image: "different" },
    { ...a, kind: "Poll" },
  ]) {
    assert.equal(
      compareGames(original, { ...retry, quiz: { questions: [q] } }),
      undefined,
    );
  }
  assert.equal(
    compareGames(original, { ...retry, quiz: { questions: [a, a] } }),
    undefined,
  );
});
test("block unrelated classes, duplicates and incomplete games", () => {
  for (const patch of [
    { roster: { id: "other" } },
    { phase: "open" },
    { created: "2025-01-01" },
    { players: [player("1"), player("1")] },
    { players: [player("")] },
  ]) {
    assert.equal(compareGames(original, { ...retry, ...patch }), undefined);
  }
});
test("50 students, unanswered attempts count as misses", () => {
  const players = Array.from({ length: 50 }, (_, i) =>
    player(String(i), i < 25),
  );
  const r = compareGames(
    { ...original, players },
    { ...retry, players: players.map((p) => player(p.student, true, true)) },
  );
  assert.deepEqual([r.before, r.after, r.total], [25, 100, 100]);
});
