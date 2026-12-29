import {test} from "node:test";import assert from "node:assert/strict";import {matchSoundPlan} from "../src/lib/matchSoundPlan.ts";
const f=(phase,round,left=10000,extra={})=>({phase,round,left,mode:"racing",players:[{name:"A",score:0}],...extra});
test("start and low-time cue once; no initial/reconnect or repeated sound",()=>{
 const ready=f("ready",0), countdown=f("countdown",0),open=f("open",0,9000),late=f("open",0,2000);
 assert.deepEqual(matchSoundPlan(undefined,countdown,false),[]);
 assert.deepEqual(matchSoundPlan(ready,countdown,false),[{name:"start"}]);
 assert.deepEqual(matchSoundPlan(countdown,countdown,false),[]);
 assert.deepEqual(matchSoundPlan(open,late,false),[{name:"tick"}]);
 assert.deepEqual(matchSoundPlan(late,late,false),[]);
});
test("own result is only announced after observed reveal; TV receives neutral cues",()=>{
 const open=f("open",0,5000),reveal=f("reveal",0,4000,{submitted:true,points:800,players:[{name:"A",score:800}]});
 assert.deepEqual(matchSoundPlan(open,reveal,false),[{name:"correct"},{name:"rise",delay:400}]);
 assert.deepEqual(matchSoundPlan(open,reveal,true),[{name:"reveal"},{name:"rise",delay:400}]);
 assert.deepEqual(matchSoundPlan(reveal,reveal,false),[]);
 assert.deepEqual(matchSoundPlan(undefined,reveal,false),[]);
 assert.deepEqual(matchSoundPlan(open,f("reveal",0,4000,{submitted:true,points:0}),false),[{name:"wrong"}]);
 assert.deepEqual(matchSoundPlan(open,f("reveal",0,4000,{submitted:false,points:0}),false),[{name:"reveal"}]);
});
test("only actual confirmed Tug hits emit impact; final cue once",()=>{
 const open=f("open",1,5000,{mode:"tug"}),reveal=f("reveal",1,4000,{mode:"tug",action:{kind:"tug",sides:[{players:1,hits:1,roundHits:1,hero:"fox"},{players:1,hits:0,roundHits:0,hero:"cat"}]}});
 assert.deepEqual(matchSoundPlan(open,reveal,true),[{name:"reveal"},{name:"tug",delay:400}]);
 assert.deepEqual(matchSoundPlan(reveal,reveal,true),[]);
 assert.deepEqual(matchSoundPlan(reveal,f("finished",1),true),[{name:"finish"}]);
});
