import test from "node:test";
import assert from "node:assert/strict";

// Local-only rehearsal: shorten the original bank to one question to force
// overtime without fabricating card wins or touching any hosted service.
globalThis.location={search:"?mode=bingo",pathname:"/demo"};
const {Rehearsal}=await import("../src/classroom/demo.ts");
for(const personal of [false,true])for(const teams of [0,2]){
 test(`Bingo ${personal?"student":"host"} ${teams?"teams":"individual"} repeats until a verified line`,()=>{
  const e=new Rehearsal(8,teams,false,78291,null,personal);
  e.rounds=e.rounds.slice(0,1);e.state.total=1;e.state.gradedTotal=1;
  let now=1000000;
  const advance=()=>personal?e.studentAdvance(now):e.play("advance",now);
  assert.equal(advance(),true);
  const first=e.read(now).q.text;
  now+=60000;
  if(personal)assert.equal(e.submitStudent(0,e.read(now-50000).q.key,now-50000),true);
  assert.equal(e.play("advance",now),true);
  const initial=e.read(now),scores=initial.board.map(p=>p.score);
  assert.equal(initial.bingo.winners.length,0);
  assert.equal(advance(),true);
  let s=e.read(now);
  assert.equal(s.bingoOvertime,true);assert.equal(s.q.text,first);
  for(let turn=0;turn<220&&s.phase!=="finished";turn++){
   if(s.phase==="open"){
    if(personal)e.submitStudent(s.idx,s.q.key,now+5000);
    now+=60000;e.play("advance",now);
    const r=e.read(now);
    assert.deepEqual(r.board.map(p=>p.score),scores);
    assert.deepEqual(r.gradedRounds,[0]);
    assert.equal(r.bingo.winnerBonus,0);
   }else {now+=1000;assert.equal(advance(),true);}
   s=e.read(now);
  }
  assert.equal(s.phase,"finished");assert.ok(s.bingo.winners.length>0);
  assert.ok(s.bingoDrawRounds.length>1);
  assert.equal(e.play("advance",now),false);
 });
}
