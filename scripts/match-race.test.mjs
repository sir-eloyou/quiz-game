import {test} from "node:test";
import assert from "node:assert/strict";
import {matchRaceFrame} from "../src/lib/matchRace.ts";
const players=(a,b)=>[{name:"A",hero:"fox",score:a},{name:"B",hero:"panda",score:b}];
const frame=(phase,round,a,b)=>({phase,round,total:3,players:players(a,b)});
test("only a confirmed same-round open-to-reveal animates released score movement",()=>{
 const open=matchRaceFrame(undefined,frame("open",1,0,0));
 const reveal=matchRaceFrame(open,frame("reveal",1,0,800));
 assert.equal(reveal.action.distance,3000);assert.equal(reveal.action.animate,true);
 assert.deepEqual(reveal.action.previous,[{name:"A",score:0},{name:"B",score:0}]);
 const repeated=matchRaceFrame(reveal,frame("reveal",1,0,800));assert.deepEqual(repeated.action,reveal.action);
 const next=matchRaceFrame(repeated,frame("open",2,0,800));assert.equal(next.action.animate,false);
 const nextReveal=matchRaceFrame(next,frame("reveal",2,740,800));assert.deepEqual(nextReveal.action.previous,[{name:"A",score:0},{name:"B",score:800}]);
});
test("late join, reconnect, skipped round, identity change and finished are settled",()=>{
 const open=matchRaceFrame(undefined,frame("open",1,0,0));
 for(const prior of [undefined,open]){const r=matchRaceFrame(prior,frame("reveal",2,740,800));assert.equal(r.action.animate,false);assert.deepEqual(r.action.previous,[{name:"A",score:740},{name:"B",score:800}]);}
 const change=frame("reveal",1,0,900);change.players[1].name="C";
 assert.equal(matchRaceFrame(open,change).action.animate,false);
 assert.equal(matchRaceFrame(open,frame("finished",3,1200,1500)).action.animate,false);
 const unsafe=matchRaceFrame(undefined,{...frame("open",1,0,0),question:{key:["secret"]},token:"secret"});
 assert(!JSON.stringify(unsafe).includes("secret"));
});