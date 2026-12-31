import test from "node:test";
import assert from "node:assert/strict";
import {scriptureDemoBank, buildScriptureQuestions, demoAnswer, demoRandom, standaloneWordCard} from "../src/lib/scriptureDemo.ts";
import {generateBoard,findWord,wordIssue} from "../src/lib/wordSearch.ts";
import {checkPractice} from "../src/lib/classReview.ts";

test("every demo has five distinct formats, guaranteed Word Search and all three scripture collections, deterministic replay",()=>{
 const encountered=new Set(),decks=new Set(),kinds=new Set();
 for(let i=0;i<400;i++){
  const seed=Math.imul(i+1,0x9e3779b1)>>>0;
  const questions=buildScriptureQuestions(seed,generateBoard);
  assert.deepEqual(questions,buildScriptureQuestions(seed,generateBoard));
  assert.equal(questions.length,5);assert.equal(new Set(questions.map(q=>q.kind)).size,5);
  assert.ok(questions.some(q=>q.kind==="Word search"));assert.ok(questions.some(q=>q.kind==="Multiple choice"));
  const cards=questions.map(q=>scriptureDemoBank.find(c=>c.prompt===q.text));
  assert.equal(new Set(cards.map(c=>c.collection)).size,3);
  const topics=cards.flatMap(c=>c.topics);assert.equal(new Set(topics).size,topics.length);
  for(const q of questions){
   encountered.add(q.text);kinds.add(q.kind);assert.equal(q.seconds,12);assert.equal(q.points,1000);assert.ok(q.note.includes(" · "));
   for(let n=0;n<4;n++){
    const correct=demoAnswer(q,true,demoRandom(seed+n)),wrong=demoAnswer(q,false,demoRandom(seed+n));
    assert.ok(correct.every(v=>typeof v==="string"&&v.length));assert.ok(wrong.every(v=>typeof v==="string"&&v.length));
    assert.equal(checkPractice(q,correct),true);assert.equal(checkPractice(q,wrong),false);
    if(q.kind==="Word search"){assert.equal(q.grid.count,q.key.length);assert.equal(q.grid.letters.length,36);for(const word of [...q.key,...q.distractors])assert.equal(findWord(q.grid,word).length,word.length);}
   }
  }
  decks.add(cards.map(c=>c.id).join("|"));
 }
 assert.equal(kinds.size,7);assert.equal(encountered.size,scriptureDemoBank.length);
 assert.ok(decks.size>200,"new games differ in question order, formats and content");
});
test("the standalone word puzzle remains valid at any level",()=>{
 for(let seed=0;seed<100;seed++){
  for(const hunt of [false,true]){
   const card=standaloneWordCard(hunt,seed);
   assert.equal(card.answers.length>1,hunt);
   for(const level of ["Easy","Medium","Hard","Expert"])assert.equal(wordIssue(card.answers,card.extras,level),"");
  }
 }
});
