import assert from "node:assert/strict";
import { prepareRoster } from "../src/classroom/roster.ts";
import {
  localDrafts,
  formats,
  fromCells,
  convert,
} from "../src/classroom/smart.ts";
const ids = prepareRoster("Name\nAri\nAri\nDe Leon, Mia", false, [
  { id: "0002", name: "B" },
]);
assert.deepEqual(
  ids.map((s) => s.id),
  ["0001", "0003", "0004"],
);
assert.equal(ids[2].name, "De Leon, Mia");
assert.equal(new Set(ids.map((s) => s.pin)).size, 3);
assert.ok(ids.every((s) => /^\d{6}$/.test(s.pin)));
assert.throws(() => prepareRoster("0001,B,123456", true, ids));
assert.equal(
  prepareRoster("ID,Name,PIN\n001,A,023456", true, [])[0].pin,
  "023456",
);
for (const kind of formats) {
  const rows = localDrafts(
    "Mercury travels closest to the Sun. Venus is hotter than Mercury. Earth has one natural satellite.",
    { kind, language: "Filipino", difficulty: "Medium", grade: "6", count: 2 },
  );
  assert.equal(rows.length, 2);
  assert.ok(rows.every((q) => q.note.includes("Ayon") && q.key.length > 0));
}
const fields = [
  "Multiple select",
  "Find primes",
  "2",
  "4",
  "5",
  "6",
  "",
  "",
  "A|C",
  "Prime numbers",
  "Medium",
  "30",
];
assert.equal(fromCells(fields).key.length, 2);
fields[8] = "B|F";
assert.throws(() => fromCells(fields));
assert.throws(() =>
  convert(
    { text: "Test", choices: ["x", "X"], answers: ["x"], explanation: "Test" },
    "Multiple choice",
    "Hard",
  ),
);
console.log(
  "Passed ID collisions, leading zeros, generated PINs, local formats, valid and invalid choices.",
);
