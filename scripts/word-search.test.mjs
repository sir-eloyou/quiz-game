import test from "node:test";
import assert from "node:assert/strict";
import {
  generateBoard,
  findWord,
  line,
  sizes,
  wordIssue,
} from "../src/lib/wordSearch.ts";
import { checkPractice } from "../src/lib/classReview.ts";

test("All levels keep every word on the grid, including dense puzzles", () => {
  for (const [level, n] of Object.entries(sizes)) {
    const key = ["SOLID", "GAS", "LIQUID"],
      extras = ["LIGHT", "LUNA", "NIÑO"];
    for (let trial = 0; trial < 50; trial++) {
      const grid = generateBoard(key, extras, level);
      assert.equal(grid.count, 3);
      assert.equal(grid.letters.length, n * n);
      for (const w of [...key, ...extras]) {
        const path = findWord(grid, w);
        assert.equal(path.length, w.length);
        if (n === 6) assert.ok([1, n].includes(path[1] - path[0]));
      }
    }
  }
});
test("Straight traces and validation", () => {
  assert.deepEqual(line(6, 0, 14), [0, 7, 14]);
  assert.deepEqual(line(6, 5, 6), []);
  assert.ok(wordIssue(["mars", " MARS "], []));
  assert.ok(wordIssue(["JUPITER"], [], "Easy"));
  assert.ok(wordIssue([""], []));
  assert.ok(wordIssue(["MARS"], ["Mars"]));
});
test("Hunt requires all words in any order", () => {
  const q = { kind: "Word search", key: ["GAS", "SOLID"] };
  assert.ok(checkPractice(q, ["SOLID", "GAS"]));
  assert.ok(!checkPractice(q, ["GAS"]));
  assert.ok(!checkPractice(q, ["GAS", "GAS"]));
});
