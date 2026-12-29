import test from "node:test";
import assert from "node:assert/strict";
import {tvRankGroups,tvPodium,tvFinaleOutcome} from "../src/lib/tvFinale.ts";
const p=(name,score)=>({name,score,hero:"fox"});
test("competition ranks preserve all real ties and skip unavailable placements",()=>{
 const rows=[p("A",100),p("B",100),p("C",80),p("D",70)];
 assert.deepEqual(tvRankGroups(rows).map(g=>[g.rank,g.players.map(x=>x.name)]),[[1,["A","B"]],[3,["C"]],[4,["D"]]]);
 assert.deepEqual(tvPodium(rows).map(g=>g.rank),[3,1]);
 assert.deepEqual(tvPodium([p("A",0),p("B",0)]),[]);
 assert.deepEqual(tvPodium([]),[]);
 assert.deepEqual(tvPodium([p("A",9)]).map(g=>g.rank),[1]);
});
test("mode result never invents a team winner or undisclosed score",()=>{
 const feed={mode:"Racing",players:[p("A",100),p("B",100)]};
 assert.equal(tvFinaleOutcome(feed).detail,"Joint finish leaders");
 assert.equal(tvFinaleOutcome({...feed,mode:"Tug of War"}).title,"TUG OF WAR COMPLETE");
 const tug={...feed,mode:"Tug of War",action:{kind:"tug",sides:[]}};
 assert.equal(tvFinaleOutcome(tug,0).title,"BLAZE WINS!");
 assert.equal(tvFinaleOutcome(tug,null).title,"IT’S A DRAW!");
 assert.equal(tvFinaleOutcome({...feed,mode:"Boss Battle"}).title,"CLASS SCORES");
});
