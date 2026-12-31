import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier === "../lib/scriptureDemo" ? specifier + ".ts" : specifier,
      context,
    );
  },
});
const { bingoLayout, bingoView } =
  await import("../src/classroom/demoBingo.ts");
hooks.deregister();
import { demoTvAction } from "../src/lib/tvAction.ts";
const fixture = (teamCount, correct) => ({
  teamCount,
  idx: 0,
  phase: "reveal",
  gradedRounds: [0],
  board: correct.map((ok, i) => ({
    name: "Player " + (i + 1),
    id: String(i),
    score: ok ? 800 : 0,
    hits: Number(ok),
    rounds: { 0: [ok, 500, ok ? 800 : 0] },
  })),
});
test("fixed columns, repeat-safe independent draws, no demo payouts, TV counts only", () => {
  const layout = bingoLayout(70, 30, 0);
  assert.deepEqual(layout, bingoLayout(70, 30, 0));
  for (const { cards, bag } of layout) {
    assert.equal(cards.length, 2);
    assert.equal(new Set(bag).size, 75);
    for (const card of cards) {
      assert.equal(new Set(card).size, 25);
      card.forEach((x, i) => assert.equal(Math.floor((x - 1) / 15), i % 5));
    }
  }
  const s = fixture(
    0,
    Array.from({ length: 30 }, (_, i) => i % 2 === 0),
  );
  const b = bingoView(s, layout, true);
  assert.deepEqual(bingoView(s, layout, true), b);
  assert.equal(b.draws, 1);
  assert.equal(b.winnerBonus, 0);
  assert.equal(b.canReserve, false);
  assert.equal(bingoView(s, layout, false).seat, null);
  assert.deepEqual(demoTvAction({ ...s, bingo: b }), {
    kind: "bingo",
    draws: 1,
    players: 30,
    winners: 0,
    signal: b.signal,
    spotlight: b.spotlight,
  });
});
test("half the team triggers one shared draw, below half or skipped earns none", () => {
  const s = fixture(2, [true, true, true, false, false, false, false, false]);
  const layout = bingoLayout(1, 8, 2),
    b = bingoView(s, layout, true);
  assert.equal(b.seat.cards.length, 1);
  assert.equal(b.seat.drawn.length, 1);
  assert.equal(b.draws, 1);
  assert.equal(bingoView({ ...s, gradedRounds: [] }, layout, true).draws, 0);
});
test("row, column and both diagonals stop future draws, points stay independent", () => {
  for (const path of [
    [0, 1, 2, 3, 4],
    [0, 5, 10, 15, 20],
    [0, 6, 12, 18, 24],
    [4, 8, 12, 16, 20],
  ]) {
    const s = fixture(0, [true]);
    s.gradedRounds = [0, 1, 2, 3, 4, 5];
    for (const i of s.gradedRounds) s.board[0].rounds[i] = [true, 500, 800];
    const layout = bingoLayout(12, 1, 0);
    layout[0].bag = path.map((i) => layout[0].cards[0][i]);
    const b = bingoView(s, layout, true);
    assert.equal(b.draws, 5);
    assert(b.seat.won);
    assert.deepEqual(b.winners, ["Player 1"]);
    assert.equal(b.winnerHighlights.length,1);
    assert.equal(b.winnerHighlights[0].name,"Player 1");
    assert.equal(b.winnerHighlights[0].coins,null);
    assert.equal(b.winnerHighlights[0].xp,null);
    assert.ok(path.every(i=>b.winnerHighlights[0].marked.includes(b.winnerHighlights[0].card[i])));
    assert.equal(b.leaders[0].points, 800);
  }
});

test("near signal highlights the missing column without exposing cards or numbers", () => {
  const s=fixture(0,[true]);s.gradedRounds=[0,1,2,3];
  for(const i of s.gradedRounds)s.board[0].rounds[i]=[true,500,800];
  const layout=bingoLayout(8,1,0),card=layout[0].cards[0];
  layout[0].bag=[...card.slice(0,4),...Array.from({length:75},(_,i)=>i+1).filter(n=>!card.slice(0,4).includes(n))];
  const b=bingoView(s,layout,false);
  assert.equal(b.signal.near,1);
  assert.ok(b.signal.letters.includes("O"));assert.equal(b.signal.progress,80);
  assert.deepEqual(Object.keys(b.signal).sort(),["letters","near","progress"]);
  assert.deepEqual(demoTvAction({...s,bingo:b}).signal,b.signal);
});

test("spotlight follows the leading line from 20% to 100%, never zero", () => {
 const s=fixture(0,[true]),layout=bingoLayout(42,1,0),card=layout[0].cards[0];
 layout[0].cards=[card];
 layout[0].bag=[...card.slice(0,5),...Array.from({length:75},(_,i)=>i+1).filter(n=>!card.slice(0,5).includes(n))];
 assert.equal(bingoView({...s,gradedRounds:[]},layout,false).spotlight,null);
 for(let count=1;count<=5;count++){
  const state={...s,idx:count-1,gradedRounds:Array.from({length:count},(_,i)=>i),
   board:[{...s.board[0],rounds:Object.fromEntries(Array.from({length:count},(_,i)=>[i,[true,500,800]]))}]};
  const b=bingoView(state,layout,false);
  assert.equal(b.spotlight.away,5-count);
  assert.equal(b.signal.progress,count*20);
  assert.deepEqual(b.spotlight.marked,card.slice(0,count));
 }
 assert.equal(bingoView({...s,phase:"open",gradedRounds:[]},layout,false).spotlight,null);
});

test("shared draws mark every card, including players who did not answer",()=>{
 const s=fixture(0,[true,false]);s.idx=1;s.gradedRounds=[0,1];
 s.board[0].rounds[1]=[false,500,0];s.board[1].rounds={0:[false,500,0],1:[true,500,800]};
 const layout=bingoLayout(12,2,0);
 const card=[1,16,31,46,61,2,17,32,47,62,3,18,33,48,63,4,19,34,49,64,5,20,35,50,65];
 for(const seat of layout)seat.cards=[card,[...card].reverse()];
 // Keep the second card well formed for this projection-only fixture.
 for(const seat of layout)seat.cards=[card];
 layout[0].bag=[2,32,...Array.from({length:75},(_,i)=>i+1).filter(n=>n!==2&&n!==32)];
 const b=bingoView(s,layout,true);
 assert.equal(b.draws,2);assert.deepEqual(b.seat.drawn,[2,32]);
 assert.deepEqual([...b.spotlight.marked].sort((a,b)=>a-b),[2,32]);
 assert.equal(b.spotlight.lastDraw,32);
 assert.deepEqual(bingoView({...s,phase:"open",gradedRounds:[0]},layout,true).seat.drawn,[2]);
});
