import assert from "node:assert/strict";
import { teamScores } from "../src/classroom/teams.ts";
const players = [100, 90, 100, 110, 100].map((score, i) => ({
  id: String(i),
  name: String(i),
  team: i % 2,
  score,
  previous: i % 2 ? 80 : 40,
}));
assert.deepEqual(
  teamScores(2, players).map((t) => t.rank),
  [1, 1],
);
players[1].score = 92;
let [leader, other] = teamScores(2, players);
assert.equal(leader.score, 101);
assert.equal(leader.members.length, 2);
assert.equal(other.rank, 2);
players[1].score = 88;
assert.equal(teamScores(2, players)[0].gain, 1);
assert.equal(
  teamScores(4, []).every((t) => t.score === 0),
  true,
);
assert.deepEqual(teamScores(0, players), []);
console.log(
  "Team scoring passed: different sizes, ties, movement and empty lobbies",
);
