import test from "node:test";
import assert from "node:assert/strict";
import {spotlightLine} from "../src/lib/bingoLineDisplay.ts";

const card=Array.from({length:25},(_,i)=>Math.floor(i%5)*15+Math.floor(i/5)+1);
test("spotlight letters follow marked positions, not a fixed B-first fill",()=>{
 const line=spotlightLine({card,marked:[card[3]]});
 assert.deepEqual(line.filled,[3]);
 assert.equal(line.percent,20);
 assert.ok(line.cells.includes(3));
});
test("line progress matches actual marked squares for rows, columns and diagonals",()=>{
 for(const indices of [[0,1,2,3,4],[0,5,10,15,20],[0,6,12,18,24],[4,8,12,16,20]]){
  for(let n=0;n<=5;n++){
   const marked=indices.slice(0,n).map(i=>card[i]);
   const line=spotlightLine({card,marked});
   assert.equal(line.percent,n*20);
   assert.equal(line.filled.length,n);
   assert.ok(line.filled.every(slot=>marked.includes(card[line.cells[slot]])));
  }
 }
 assert.equal(spotlightLine(null),null);
});
