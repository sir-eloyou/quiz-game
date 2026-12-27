import test from "node:test";
import assert from "node:assert/strict";
import {nextRacePresentation,finishRacePresentation,replayRacePresentation,settleRacePresentation,shouldAutoReturnRace,raceFrameElapsed,RACE_MOVE_MS,RACE_READING_MS} from "../src/lib/racePresentation.ts";
import {nextRoundReview,reviewWait} from "../src/lib/roundReview.ts";
test("fresh race reveal is pending until actual completion, not wall clock",()=>{
 let g=nextRacePresentation(null,"0");assert.deepEqual(g,{key:"0",cycle:0,complete:false,settled:false});assert.equal(nextRacePresentation(g,"0"),g);
 let review=nextRoundReview(null,"review:0",g.complete,0);
 assert.equal(reviewWait(review,"review:0",5,999999),Infinity);
 g=finishRacePresentation(g,"0",0);review=nextRoundReview(review,"review:0",g.complete,10000);
 assert.equal(reviewWait(review,"review:0",5,10000),5000);
 assert.equal(reviewWait(review,"review:0",5,14999),1);
 assert.equal(reviewWait(review,"review:0",5,15000),0);
});
test("visible-frame time does not count a freeze or background pause",()=>{
 assert.equal(raceFrameElapsed(0,null,2000,true),0);
 assert.equal(raceFrameElapsed(0,2000,4300,true),100);
 assert.equal(raceFrameElapsed(100,4300,5000,false),100);
 assert.equal(raceFrameElapsed(100,null,8000,true),100);
 assert.equal(RACE_MOVE_MS+RACE_READING_MS,3150);
});
test("replay renews presentation, stale callbacks cannot dismiss it or the next lap",()=>{
 const a=nextRacePresentation(null,"0"),b=finishRacePresentation(a,"0",0),r=replayRacePresentation(b);
 assert.equal(r.complete,false);assert.equal(r.cycle,1);assert.equal(finishRacePresentation(r,"0",0),r);
 const n=nextRacePresentation(r,"1");assert.equal(finishRacePresentation(n,"0",1),n);
 assert.equal(finishRacePresentation(n,"1",0).complete,true);assert.equal(nextRacePresentation(n,null),null);
});

test("manual playback completion never dismisses automatically; explicit return and auto mode are distinct",()=>{
 const p=nextRacePresentation(null,"1"),settled=settleRacePresentation(p,"1",0);
 assert.equal(settled.settled,true);assert.equal(settled.complete,false);
 assert.equal(shouldAutoReturnRace(settled,false,false),false);
 assert.equal(shouldAutoReturnRace(settled,true,true),false);
 assert.equal(shouldAutoReturnRace(settled,true,false),true);
 assert.equal(finishRacePresentation(settled,"1",0).complete,true);
 const replay=replayRacePresentation(finishRacePresentation(settled,"1",0));
 assert.equal(replay.settled,false);assert.equal(settleRacePresentation(replay,"1",0),replay);
});
