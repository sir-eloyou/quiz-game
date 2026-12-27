import test from "node:test";import assert from "node:assert/strict";
import {ceremonyKey,nextCeremonyGate,holdAdvance,REVEAL_DURATION} from "../src/lib/leaderboardCeremony.ts";
test("one host gate per reveal round, no student gate, no duplicate, must hold even when minimum Auto Next delay elapsed",()=>{
  assert.equal(ceremonyKey(0,"open",true,30),null);
  assert.equal(ceremonyKey(0,"reveal",false,30),null);
  assert.equal(ceremonyKey(0,"reveal",true,0),null);
  const k=ceremonyKey(0,"reveal",true,30);
  const first=nextCeremonyGate(null,k,true);assert.ok(holdAdvance(first,k));
  assert.equal(nextCeremonyGate(first,k,true),first);
  const finished={...first,complete:true};assert.equal(nextCeremonyGate(finished,k,true),finished);assert.equal(holdAdvance(finished,k),false);
  assert.equal(nextCeremonyGate(finished,null,true),null);
  assert.equal(holdAdvance(nextCeremonyGate(null,k,false),k),false);
  assert.equal(REVEAL_DURATION,5870);assert.ok(holdAdvance(first,k),"elapsed wall clock never bypasses gate");
});
