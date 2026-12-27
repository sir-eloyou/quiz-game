import test from "node:test";import assert from "node:assert/strict";import {nextRoundReview,reviewWait} from "../src/lib/roundReview.ts";
test("a reveal remains held until visible, then a full configured delay from return",()=>{
 const k="review:1";let gate=nextRoundReview(null,k,false,100);assert.equal(reviewWait(gate,k,5,100000),Infinity);
 gate=nextRoundReview(gate,k,true,100000);assert.equal(reviewWait(gate,k,5,100000),5000);
 assert.equal(nextRoundReview(gate,k,true,103000),gate);assert.equal(reviewWait(gate,k,5,104999),1);assert.equal(reviewWait(gate,k,5,105000),0);
 assert.equal(reviewWait(gate,k,8,105000),3000);assert.equal(reviewWait(gate,k,12,105000),7000);
});
test("next rounds reset and open rounds preserve existing auto-tick path",()=>{
 const old=nextRoundReview(null,"review:1",true,0);assert.equal(reviewWait(old,null,8,0),0);
 assert.equal(reviewWait(old,"review:2",8,10000),Infinity);
 const fresh=nextRoundReview(old,"review:2",true,10000);assert.equal(reviewWait(fresh,"review:2",8,10000),8000);
 assert.equal(nextRoundReview(fresh,null,true,0),null);
});
