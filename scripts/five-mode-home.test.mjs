import assert from "node:assert/strict";
import {test} from "node:test";
import {HOME_GAME_MODES,homeGameMode,homeHostHref,homeMatchHref,homeMatchSetupHref} from "../src/lib/homeGameModes.ts";

test("the hub offers five unique existing host modes",()=>{
 assert.deepEqual(HOME_GAME_MODES.map(x=>x.id),["classic","racing","tug","boss","bingo"]);
 for(const m of HOME_GAME_MODES){
  assert.equal(homeGameMode(m.id),m.id);
  assert.equal(homeHostHref("a/b",m.id),"/quizzes/a%2Fb/host?mode="+m.id);
 }
 assert.equal(homeGameMode("unknown"),undefined);
 assert.equal(homeGameMode(["boss"]),undefined);
});
test("only supported public modes enter matchmaking",()=>{
 for(const mode of ["classic","racing","tug","bingo"]){
  const url=new URL(homeMatchHref("a b",mode,true),"https://example.test");
  assert.equal(url.searchParams.get("quiz"),"a b");
  assert.equal(url.searchParams.get("mode"),mode);
  assert.equal(url.searchParams.get("group"),"1");
 }
 assert.equal(homeMatchHref("id","boss"),undefined);
 assert.equal(new URL(homeMatchHref("id","bingo"),"https://example.test").searchParams.get("mode"),"bingo");
});

test("match setup selects a mode without exposing quiz lists on Home",()=>{
 for(const m of ["classic","racing","tug","bingo"]) assert.equal(homeMatchSetupHref(m),"/match?mode="+m);
 assert.equal(homeMatchSetupHref("boss"),undefined);
 assert.equal(homeMatchSetupHref("bingo"),"/match?mode=bingo");
});
