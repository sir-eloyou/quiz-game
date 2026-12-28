import { test } from "node:test";
import assert from "node:assert/strict";
import {
  gameIssue,
  huntScore,
  shuffleLetters,
} from "../src/lib/learningGames.ts";
test("Speed Hunt gives proportional credit for distinct targets only", () => {
  const key = ["GAS", "SOLID", "LIQUID"];
  assert.equal(huntScore(key, ["SOLID", "GAS", "SOLID"], 1000), 667);
  assert.equal(huntScore(key, ["LIGHT"], 1000), 0);
  assert.equal(huntScore(key, [...key].reverse(), 1000), 1000);
});
test("Scramble preserves repeated letters and never starts solved", () => {
  for (const word of ["BANANA", "EARTH", "NIÑO"]) {
    for (const rand of [() => 0, () => 0.999, Math.random]) {
      const deck = shuffleLetters(word, rand);
      assert.notEqual(deck.join(""), word);
      assert.deepEqual(deck.sort(), [...word].sort());
    }
  }
  assert.ok(gameIssue("Word Scramble", ["AAAA"]));
});
test("Teacher validation rejects duplicates and supports Filipino letters", () => {
  assert.ok(gameIssue("Memory Match", ["Sun", " SUN "]));
  assert.ok(gameIssue("Mystery Word", ["A", "B"]));
  assert.equal(gameIssue("Mystery Word", ["NIÑO"]), "");
  assert.equal(gameIssue("Memory Match", ["Moon", "Earth"]), "");
});
