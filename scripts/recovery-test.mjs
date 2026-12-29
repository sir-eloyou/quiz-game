// Run with Node 22.18+ using node scripts/recovery-test.mjs
import assert from "node:assert/strict";
import {
  readDraft,
  writeDraft,
  clearStaleDraft,
} from "../src/classroom/recovery.ts";

const memory = new Map();
Object.defineProperty(globalThis, "sessionStorage", {
  value: {
    getItem: (k) => memory.get(k),
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  },
});
const draft = { code: "1234567", seat: "first", idx: 0 };
const question = { wordLength:6, grid:{count:3}, options: [{ id: "a" }, { id: "b" }], bank: ["one", "two"] };
for (const [kind, values] of [
  ...["Multiple choice", "True / false", "Poll", "Image quiz"].map((kind) => [
    kind,
    ["a"],
  ]),
  ["Multiple select", ["a", "b"]],
  ["Puzzle", ["b", "a"]],
  ["Matching", ["", "two"]],
  ["Pin image", ["32.01", "74.15"]],
  ["Word cloud", ["hello"]],
  ["Speed Hunt", ["GAS","SOLID"]],
  ["Memory Match", ["one"]],
  ["Mystery Word", ["SAT"]],
  ["Word Scramble", ["EA"]],
  ["Type answer", ["draft text"]],
]) {
  const q = { ...question, kind };
  assert.equal(writeDraft(draft, values), true);
  assert.deepEqual(readDraft(draft, q), values, kind);
  for (const changed of [{ seat: "second" }, { idx: 1 }, { code: "7654321" }])
    assert.deepEqual(readDraft({ ...draft, ...changed }, q), []);
}
const state = {
  mine: "first",
  idx: 0,
  phase: "open",
  left: 5000,
  board: [{ id: "first", answered: false }],
};
for (const changed of [
  { phase: "reveal" },
  { left: 0 },
  { board: [{ id: "first", answered: true }] },
  { idx: 1 },
  { mine: "other" },
]) {
  writeDraft(draft, ["b"]);
  clearStaleDraft(draft.code, { ...state, paused: true });
  assert.deepEqual(readDraft(draft, question), ["b"]);
  clearStaleDraft(draft.code, { ...state, ...changed });
  assert.equal(memory.size, 0);
}
writeDraft(draft, ["a"]);
assert.deepEqual(readDraft(draft, { options: [{ id: "b" }] }), []);
const key = [...memory.keys()][0];
memory.set(key, "broken");
assert.deepEqual(readDraft(draft, question), []);
memory.set(
  key,
  JSON.stringify({ expires: 0, value: { ...draft, values: ["a"] } }),
);
assert.deepEqual(readDraft(draft, question), []);
console.log(
  "Draft recovery passed for ten types, isolation, hints, pauses, expiry and cleanup.",
);

const { saveSeat, activeRoom, rememberRoom, canRetryAnswer, seatDenied, forgetSeat } =
  await import("../src/classroom/recovery.ts");
const live={phase:"open",idx:1,mine:"seat",board:[{id:"seat"}],left:500};
const answer={seat:"seat",idx:1,answer:["a"]};
saveSeat(draft.code,"test-token","first");
assert.equal(activeRoom("first"),null);
rememberRoom(draft.code,"first",live);
assert.equal(activeRoom("first"),draft.code);
assert.equal(canRetryAnswer(live,answer),true);
for(const different of [{paused:true},{countdown:1},{left:0},{idx:2},{mine:"other"},{board:[]},{board:[{id:"seat",answered:true}]},{phase:"finished"}])
 assert.equal(canRetryAnswer({...live,...different},answer),false);
assert.ok(seatDenied(Error("Rejoin using your PIN")));
assert.ok(!seatDenied(Error("Network failed")));
assert.equal(activeRoom("second"),null);
assert.equal(activeRoom("first"),null);
saveSeat(draft.code,"test-token","guest");
rememberRoom(draft.code,"guest",live);
rememberRoom(draft.code,"guest",{...live,phase:"finished"});
assert.equal(activeRoom("guest"),null);
forgetSeat(draft.code);
console.log("Seat isolation, finished room, rejected credentials and replay filters passed");
