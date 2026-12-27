import test from "node:test";import assert from "node:assert/strict";import {podiumOrder,hasEqualScore} from "../src/lib/podiumReveal.ts";
test("reveals actual slots third, second, first; handles smaller fields",()=>{assert.deepEqual(podiumOrder(30),[2,1,0]);assert.deepEqual(podiumOrder(2),[1,0]);assert.deepEqual(podiumOrder(1),[0]);assert.deepEqual(podiumOrder(0),[]);});
test("recognizes tied scores without changing ordinal display",()=>{assert.equal(hasEqualScore([{score:100},{score:100},{score:90}],0),true);assert.equal(hasEqualScore([{score:100},{score:100},{score:90}],2),false);});
