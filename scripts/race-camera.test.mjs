import assert from "node:assert/strict";
import {scorePosition,followCamera,raceEdge,VIEW_SPAN} from "../src/lib/race-camera.ts";
assert.equal(scorePosition(0,5000),0);
let previous=0;
for(let points=0;points<=10000;points+=100){const pos=scorePosition(points,5000);assert(pos>=previous&&pos<=.94);previous=pos;}
for(let i=0;i<=100;i++){const p=i/100,c=followCamera(p,"follow");assert(c>=0&&c<=1-VIEW_SPAN+1e-8);assert(p>=c-1e-8&&p<=c+VIEW_SPAN+1e-8);assert.equal(raceEdge(p,c,"follow"),"");assert.equal(followCamera(p,"overview"),0);}
assert.equal(raceEdge(.01,.5,"follow"),"behind");
assert.equal(raceEdge(.99,.1,"follow"),"ahead");
assert.equal(raceEdge(.99,.1,"overview"),"");
console.log("Camera bounds, monotonic visual score positions, focus visibility and off-screen labels verified.");
