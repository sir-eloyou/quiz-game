import assert from "node:assert/strict";
import { rankGains } from "../src/lib/rankMovement.ts";
import test from "node:test";
test("a scoring player climbs actual displayed ranks; ties and scores unchanged",()=>{
  const before=[{id:"a",score:100},{id:"b",score:90},{id:"c",score:80},{id:"d",score:70}];
  const after=[{id:"d",score:110},{id:"a",score:100},{id:"b",score:90},{id:"c",score:80}];
  assert.deepEqual([...rankGains(after,before)],[["d",3]]);
  assert.equal(rankGains([before[1],before[2],before[3]],before).size,0);
  assert.equal(rankGains([{id:"new",score:500},...before],before).size,0);
  const tied=[{id:"x",score:100},{id:"y",score:100}];
  assert.equal(rankGains([...tied].reverse(),tied).size,0);
});
