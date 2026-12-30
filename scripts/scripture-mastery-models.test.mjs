import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {SCRIPTURE_HEROES,SCRIPTURE_MASTERY_HEROES,scriptureHero,originalHeroId} from "../src/lib/scriptureHeroes.ts";
import {scriptureHeroMotion} from "../src/lib/scriptureHeroMotion.ts";
const dir="public/characters/";
const originals=SCRIPTURE_HEROES.map(x=>x.id);assert.equal(originals.length,32);
assert.equal(SCRIPTURE_MASTERY_HEROES.length,3);assert.deepEqual(SCRIPTURE_MASTERY_HEROES.map(x=>[x.cost,x.target,x.threshold]),[[10,2,80],[20,3,85],[30,5,90]]);
for(const spec of SCRIPTURE_MASTERY_HEROES){
 assert.ok(!originals.includes(spec.id));assert.equal(originalHeroId(spec.id),spec.baseId);
 assert.equal(scriptureHero(spec.baseId).gender,spec.gender);
 assert.notEqual(scriptureHero(spec.baseId).cloth,spec.cloth);
 const buf=fs.readFileSync(dir+spec.id+".glb"),original=fs.readFileSync(dir+spec.baseId+".glb");
 assert.equal(buf.readUInt32LE(0),0x46546c67);assert.equal(buf.readUInt32LE(4),2);assert.equal(buf.readUInt32LE(8),buf.length);
 assert.notEqual(createHash("sha256").update(buf).digest("hex"),createHash("sha256").update(original).digest("hex"));
 const g=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString()),labels=g.animations.map(a=>a.name);
 for(const label of ["Run","Idle","Cheer","Win","Wave","Bow","Sad",scriptureHeroMotion(spec.id)[0]])assert.ok(labels.includes(label),spec.id+" missing "+label);
 assert.ok(g.nodes.some(n=>n.name==="GripSocketR")&&g.nodes.some(n=>n.name==="ScriptureProp"));
 if(spec.masteryTier==="Rare")assert.ok(g.nodes.some(n=>n.name==="MasteryRoyalCirclet"));
 if(spec.masteryTier==="Legendary")assert.ok(g.materials.some(m=>m.name==="MasteryWaxSeal"));
 console.log("PASS",spec.id,buf.length,"bytes",labels.length,"animation clips");
}
console.log("PASS all three premium model variants; 32 original scripture definitions retained.");
