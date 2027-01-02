import test from "node:test";
import assert from "node:assert/strict";
import {publicQuizTopic,groupPublicQuizzes} from "../src/lib/publicQuizTopics.ts";
test("uses explicit public topics or clear title prefixes, without guessing",()=>{
 assert.equal(publicQuizTopic({code:"1",title:"Weekly",topic:" History "}),"History");
 assert.equal(publicQuizTopic({code:"2",title:"Come, Follow Me 2027 | Jan 25–31 | Matthew 4"}),"Come, Follow Me 2027");
 assert.equal(publicQuizTopic({code:"3",title:"15 | Review"}),"Other quizzes");
 assert.equal(publicQuizTopic({code:"4",title:"Uncategorized"}),"Other quizzes");
});
test("groups case-insensitively, searches title and topic, and puts other last",()=>{
 const q=[{code:"1",title:"Uncategorized"},{code:"2",title:"History | Rome"},{code:"3",title:"history | Egypt"},{code:"4",title:"Science | Mars"}];
 assert.deepEqual(groupPublicQuizzes(q,"").map(g=>[g.label,g.quizzes.length]),[["History",2],["Science",1],["Other quizzes",1]]);
 assert.deepEqual(groupPublicQuizzes(q," EGYPT ").flatMap(g=>g.quizzes.map(q=>q.code)),["3"]);
 assert.equal(groupPublicQuizzes(q,"history")[0].quizzes.length,2);
 assert.deepEqual(groupPublicQuizzes(q,"absent"),[]);
});
