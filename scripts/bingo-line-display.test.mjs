import test from "node:test";
import assert from "node:assert/strict";
import {spotlightLine,bingoProgressLetters} from "../src/lib/bingoLineDisplay.ts";

const card=Array.from({length:25},(_,i)=>Math.floor(i%5)*15+Math.floor(i/5)+1);
test("spotlight line geometry tracks actual marked positions",()=>{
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

test("BINGO progress fills left to right at each 20 percent step",()=>{
 const expected=["00000","10000","11000","11100","11110","11111"];
 for(let i=0;i<=5;i++)assert.equal(bingoProgressLetters(i*20).map(Number).join(""),expected[i]);
 const line=spotlightLine({card,marked:[card[3]]});
 assert.deepEqual(line.filled,[3]); // Actual card positions remain unchanged.
 assert.equal(bingoProgressLetters(line.percent).map(Number).join(""),"10000");
});
