import assert from "node:assert/strict";
import fs from "node:fs";
import { AnimationMixer, Box3, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SCRIPTURE_HEROES } from "../src/lib/scriptureHeroes.ts";
import { scriptureHeroMotion } from "../src/lib/scriptureHeroMotion.ts";
import { faceCode } from "../src/lib/faces.ts";
const ids=SCRIPTURE_HEROES.map(s=>s.id);
assert.equal(ids.length,32); assert.equal(new Set(ids).size,32);
assert.equal(new Set(ids.map(id=>faceCode(id))).size,32);
for(const category of ["Old Testament","New Testament"]){const collection=SCRIPTURE_HEROES.filter(h=>h.category===category);assert.equal(collection.length,12);assert.equal(collection.filter(h=>h.gender==="female").length,6);assert.equal(collection.filter(h=>h.gender==="male").length,6);assert.equal(new Set(collection.map(h=>h.prop)).size,11);}
assert.equal(SCRIPTURE_HEROES.filter(h=>h.category==="Book of Mormon").length,8);
const loader=new GLTFLoader();
const signatures=new Set();
for(const hero of SCRIPTURE_HEROES){
 const url=new URL("../public/characters/"+hero.id+".glb",import.meta.url);
 const data=fs.readFileSync(url);
 const gltf=await new Promise((resolve,reject)=>loader.parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"",resolve,reject));
 for(const name of ["Character","Torso","Head","ArmL","ArmR","LegL","LegR","KneeL","KneeR","AnkleL","AnkleR","Voice","Smile","ScriptureProp","ScriptureHair","Face_"+faceCode(hero.id)[0]])assert.ok(gltf.scene.getObjectByName(name),hero.id+" missing "+name);
 let meshCount=0;let tris=0;
 gltf.scene.traverse(o=>{if(o.isMesh){meshCount++;tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
 assert.ok(meshCount>30 && tris<200000,hero.id+" unreasonable geometry");
 const bounds=new Box3().setFromObject(gltf.scene);const size=bounds.getSize(new Vector3());
 assert.ok(Number.isFinite(size.length()) && size.y>1.8 && size.y<3.8);
 const mixer=new AnimationMixer(gltf.scene);
 for(const name of ["Idle","Wave","Bow","Run","Cheer","Win","Top move","Dance","Backflip","Sad"]){
  const clip=gltf.animations.find(c=>c.name===name);assert.ok(clip,hero.id+" lacks "+name);
  assert.ok(clip.tracks.every(t=>gltf.scene.getObjectByName(t.name.split(".")[0])));
  mixer.stopAllAction();mixer.clipAction(clip).reset().play();mixer.update(0.32);
 }
 // All theatrical actions use a gentle bow or wave, no full-body flips.
 for(const name of ["Top move","Backflip","Dance","Cheer","Win"])assert.ok(!gltf.animations.find(c=>c.name===name).tracks.some(t=>t.name==="Character.quaternion"));
 const prop=gltf.scene.getObjectByName("ScriptureProp"),socket=gltf.scene.getObjectByName("GripSocketR"),contact=gltf.scene.getObjectByName("PropGripPoint");
 assert.ok(prop.children.length>1&&prop.parent===socket&&socket.parent.name==="HandR",hero.id+" hand grip");
 assert.ok(gltf.scene.getObjectByName("ForearmR")&&gltf.scene.getObjectByName("FingersR")&&gltf.scene.getObjectByName("ForearmL"));
 const signature=gltf.animations.find(c=>c.name===scriptureHeroMotion(hero.id)[0]);
 assert.ok(signature&&Math.abs(signature.duration-2.4)<.0001,hero.id+" signature action");
 const signatureKey=JSON.stringify(signature.tracks.map(t=>Array.from(t.values)));assert.ok(!signatures.has(signatureKey),hero.id+" duplicate gesture");signatures.add(signatureKey);
 let start=null,maxTravel=0;
 mixer.stopAllAction();const action=mixer.clipAction(signature).reset();action.setLoop(2200,1);action.clampWhenFinished=true;action.play();
 for(let i=0;i<9;i++){
  mixer.update(i===0?0:.28);gltf.scene.updateMatrixWorld(true);
  const a=socket.getWorldPosition(new Vector3()),b=contact.getWorldPosition(new Vector3());
  assert.ok(a.distanceTo(b)<.0001,hero.id+" prop detached");
  if(!start)start=a.clone();else maxTravel=Math.max(maxTravel,a.distanceTo(start));
 }
 assert.ok(maxTravel>.025,hero.id+" no meaningful grip motion");
 mixer.stopAllAction();
 console.log(hero.id,meshCount,"meshes",Math.round(tris),"triangles",Math.round(data.length/1024),"KiB");
}
console.log("Scripture collection: all 32 models and animation aliases passed.");

