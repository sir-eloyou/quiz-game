import assert from "node:assert/strict";
import test from "node:test";
import {tugSideDirection,tugPreviousMarker,tugSidesFromRows} from "../src/lib/tugMotion.ts";
const side=(players,hits,roundHits)=>({players,hits,roundHits});
test("shared direction follows the actual normalized marker",()=>{
 const left=[side(3,3,2),side(3,1,0)],right=[side(3,1,0),side(3,3,2)];
 assert.equal(tugSideDirection(left),0);assert.equal(tugSideDirection(right),1);
 assert.equal(tugPreviousMarker(left),50);assert.equal(tugPreviousMarker(right),50);
 assert.equal(tugSideDirection([side(3,2,1),side(3,2,1)]),null);
 assert.equal(tugSideDirection([side(3,2,0),side(3,1,0)]),null);
 // Equal raw hits do not imply equal pulls when team sizes differ.
 assert.equal(tugSideDirection([side(2,2,1),side(4,2,1)]),0);
});
test("classroom rows and released TV sides use identical values",()=>{
 const rows=[{team:0,hits:2,last:{correct:true}},{team:0,hits:1,last:{correct:false}},
  {team:1,hits:1,last:{correct:null}}];
 const sides=tugSidesFromRows(rows);
 assert.deepEqual(sides,[side(2,3,1),side(1,1,0)]);
 assert.equal(tugSideDirection(sides),0);
});
