import test from "node:test";
import assert from "node:assert/strict";
import { bonusFor, challengePoints, questProgress } from "../src/lib/challenges.ts";

test("Standard and old saved rooms have no bonuses", () => {
  for (const mode of [undefined, "standard"])
    assert.equal(bonusFor(mode, 0, 1, Math.random), undefined);
});
test("Remix rotates bonuses and the last round overrides the rotation", () => {
  const rounds = Array.from({length:5}, (_,i)=>bonusFor("remix",i,5,()=>i/5));
  assert.deepEqual(rounds, ["mystery50","double","comeback","mystery100","final"]);
  for (const mode of ["survival","quest"]) {
    assert.equal(bonusFor(mode,0,2,Math.random),undefined);
    assert.equal(bonusFor(mode,1,2,Math.random),"final");
  }
});
test("Double cannot stack and only trailing seats earn comeback points", () => {
  assert.equal(challengePoints(750,"final",true,true),1500);
  assert.equal(challengePoints(750,"double",false,true),1500);
  assert.equal(challengePoints(750,"comeback",false,false),750);
  assert.equal(challengePoints(750,"comeback",true,false),1000);
  assert.equal(challengePoints(750,"mystery50",true,true),1550);
});
test("Quest unlocks at whole-answer thresholds and scales to tiny classes", () => {
  assert.deepEqual(questProgress(30,5,29),{goal:90,count:3,cleared:0,next:30});
  assert.equal(questProgress(30,5,30).cleared,1);
  assert.equal(questProgress(30,5,90).cleared,3);
  assert.equal(questProgress(1,1,1).cleared,1);
  assert.equal(questProgress(1,0,0).count,0);
});
