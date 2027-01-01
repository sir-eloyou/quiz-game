import test from "node:test";
import assert from "node:assert/strict";
import {bingoWinnerQueue,validWinnerCards} from "../src/lib/bingoWinnerHighlights.ts";
const card=Array.from({length:25},(_,i)=>Math.floor(i%5)*15+Math.floor(i/5)+1);
const winner=name=>({name,card,marked:card.slice(0,5),coins:50,xp:null});
test("podium first, every additional verified winner once, no invented card or reward",()=>{
 const players=[5,4,3,2,1].map((score,i)=>({name:"P"+(i+1),score}));
 const q=bingoWinnerQueue(players,[winner("P1"),winner("P4"),winner("P5")]);
 assert.deepEqual(q.map(e=>e.player.name),["P1","P2","P3","P4","P5"]);
 assert.equal(q[1].bingo,undefined);
 assert.equal(q[3].bingo.coins,50);
 assert.equal(q[3].bingo.xp,null);
 assert.equal(bingoWinnerQueue(players,[winner("P2"),winner("P2")]).length,3);
});
test("reject malformed winner cards and reward values",()=>{
 assert.equal(validWinnerCards([winner("P1")]).length,1);
 assert.deepEqual(validWinnerCards([{...winner("P1"),card:[1]},{...winner("P2"),coins:-1},null]),[]);
});
