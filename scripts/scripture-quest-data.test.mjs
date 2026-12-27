import test from "node:test";
import assert from "node:assert/strict";
import {quests,advanceQuest,correctQuestAnswer,localQuestXp,normalizeQuestProgress,questXp} from "../src/app/design-preview/scriptureQuestData.ts";
test("four distinct source-linked quests each contain 3–5 original challenges",()=>{
 assert.deepEqual(quests.map(q=>q.collection),["Old Testament","New Testament","Book of Mormon","Doctrine and Covenants"]);
 assert.equal(new Set(quests.map(q=>q.id)).size,4);
 for(const q of quests){assert.ok(q.challenges.length>=3&&q.challenges.length<=5);assert.ok(q.reading.every(r=>r.url.startsWith("https://www.churchofjesuschrist.org/study/scriptures/")));
  for(const c of q.challenges){assert.equal(new Set(c.options).size,c.options.length);assert.ok(c.explain.length>10&&c.reference.length>0);
   if(c.kind==="choice"){assert.ok(correctQuestAnswer(c,[c.correct]));assert.equal(correctQuestAnswer(c,[(c.correct+1)%c.options.length]),false)}
   else{assert.deepEqual([...c.correct].sort((a,b)=>a-b),[0,1,2]);assert.ok(correctQuestAnswer(c,c.correct));assert.equal(correctQuestAnswer(c,[...c.correct].reverse()),false);assert.equal(correctQuestAnswer(c,[c.correct[0]]),false);}
  }
 }
});
test("progress preserves retry and repeated completion, XP granted once per quest",()=>{
 const q=quests[0];let p=advanceQuest({},q,1);assert.equal(localQuestXp(p),0);p=advanceQuest(p,q,0);assert.equal(p[q.id].steps,1);p=advanceQuest(p,q,2,true);assert.equal(p[q.id].complete,false);p=advanceQuest(p,q,4,true);assert.equal(localQuestXp(p),questXp);p=advanceQuest(p,q,4,true);assert.equal(localQuestXp(p),questXp);assert.deepEqual(normalizeQuestProgress(p),p);
});
test("storage parser rejects malformed records and strips unrelated/private text",()=>{
 assert.deepEqual(normalizeQuestProgress({jordan:{steps:20,complete:true},neighbor:{steps:2,complete:true,reflection:"private"},bad:{steps:4,complete:true}}),{neighbor:{steps:2,complete:false}});
 assert.deepEqual(normalizeQuestProgress(null),{});
});
