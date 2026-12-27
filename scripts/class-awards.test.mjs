import test from "node:test";
import assert from "node:assert/strict";
import {classAwards} from "../src/lib/classAwards.ts";

test("ties, unanswered rounds, skipped rounds and team eligibility",()=>{
 const a={name:"A",score:90,rounds:{0:[true,400,90],1:[true,20,100]}};
 const b={name:"B",score:100,rounds:{2:[true,400,100]}};
 const awards=classAwards([a,b],[0,2]);
 const find=title=>awards.find(x=>x.title===title)?.winners;
 assert.deepEqual(find("Lightning Mind"),[a,b]);
 assert.deepEqual(find("Sharpshooter"),[a,b]);
 assert.deepEqual(find("Never Give Up"),[b]);
 assert.deepEqual(find("Biggest Comeback"),[b]);
 assert.equal(find("Team Hero"),undefined);
 assert.equal(find("Perfect Scholar"),undefined);
 assert.equal(find("Unstoppable"),undefined);
 assert.deepEqual(classAwards([a,b],[]),[]);
});
test("perfect performance, streak and top team contribution",()=>{
 const winner={name:"C",team:0,score:150,rounds:{0:[true,200,70],1:[true,100,80]}};
 const awards=classAwards([winner],[0,1]);
 for(const title of ["Perfect Scholar","Team Hero","Unstoppable"])assert.deepEqual(awards.find(a=>a.title===title)?.winners,[winner]);
 assert.deepEqual(classAwards([{name:"D",score:0,rounds:{}}],[0]),[]);
});
