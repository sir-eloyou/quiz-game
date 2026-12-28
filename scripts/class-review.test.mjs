import test from "node:test";
import assert from "node:assert/strict";
import { reviewOrder, checkPractice } from "../src/lib/classReview.ts";

test("Only played graded rounds, hardest first with stable ties", () => {
  const qs = [
    {},
    { kind: "Poll" },
    { skipped: true },
    {},
    { kind: "Word cloud" },
    {},
    {},
  ];
  const count = (i) => (i === 0 ? 4 : 1);
  assert.deepEqual(
    reviewOrder(qs, 5, count, [0, 1, 2, 3, 4, 5]).map((t) => t.i),
    [3, 5, 0],
  );
  assert.equal(reviewOrder(qs, 0, count).length, 0);
  assert.equal(reviewOrder(qs, 5, count).length, 4);
});
test("Selections require all correct options, sequences preserve order", () => {
  const key = ["x", "y"];
  for (const kind of ["Puzzle", "Matching", "Multiple select"]) {
    assert.ok(checkPractice({ kind, key }, key));
    assert.equal(
      checkPractice({ kind, key }, ["y", "x"]),
      kind === "Multiple select",
    );
    assert.ok(!checkPractice({ kind, key }, ["x", "x"]));
  }
});
test("Accept text variants and enforce pin radius", () => {
  assert.ok(
    checkPractice({ kind: "Type answer", key: ["two", "2"] }, [" TWO "]),
  );
  const q = { kind: "Pin image", key: ["50", "50"] };
  assert.ok(checkPractice(q, ["42", "50"]));
  assert.ok(!checkPractice(q, ["42", "51"]));
  assert.ok(!checkPractice(q, []));
});
