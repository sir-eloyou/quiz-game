// Test the actual shared Three.js renderer preparation/dressing path against real exported GLBs.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import assert from "node:assert/strict";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SCRIPTURE_HEROES as roster } from "../src/lib/scriptureHeroes.ts";
const folder=fs.mkdtempSync(path.join(process.cwd(),".hero-test-"));
try{
 for(const [src,dest] of [["src/lib/scriptureHeroes.ts","scriptureHeroes"],["src/lib/characters.ts","characters"],["src/lib/faces.ts","faces"],["src/components/heroRig.ts","heroRig"]]){
  let source=fs.readFileSync(src,"utf8").replace(/from ["'](?:@\/lib\/|\.\/)(scriptureHeroes|characters|faces)["']/g,'from "./$1.mjs"');
  fs.writeFileSync(path.join(folder,dest+".mjs"),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);
 }
 const {prepare,dress}=await import(pathToFileURL(path.join(folder,"heroRig.mjs")).href);
 const loader=new GLTFLoader();
 async function load(id){const data=fs.readFileSync("public/characters/"+id+".glb");return await new Promise((resolve,reject)=>loader.parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"",resolve,reject))}
 for(const hero of roster){
  const rig=prepare(await load(hero.id));
  const signature=rig.root.getObjectByName("ScriptureHair");
  dress(rig,{characterId:hero.id,color:hero.defaultColor,item:"none"},"Idle");
  assert.equal(signature.visible,true);
  assert.equal(rig.fabric.color.getHexString(),hero.cloth.slice(1).toLowerCase());
  const alt=hero.defaultColor==="purple"?"red":"purple";
  dress(rig,{characterId:hero.id,color:alt,face:"111111",hair:"buns",outfit:"scarf",item:"glasses"},"Wave");
  assert.equal(signature.visible,false);assert.ok(rig.items.Hair_buns.visible);assert.ok(rig.items.Outfit_scarf.visible);assert.ok(rig.items.Item_glasses.visible);assert.ok(rig.items.Face_1.visible);
  assert.equal(rig.fabric.color.getHexString(),alt==="red"?"ff5d5d":"9b6bff");
  assert.ok(rig.root.getObjectByName("ScriptureProp").visible);
  dress(rig,{characterId:hero.id,color:hero.defaultColor,item:"none"},"Idle");
  assert.ok(signature.visible&&!rig.items.Hair_buns.visible&&!rig.items.Outfit_scarf.visible&&!rig.items.Item_glasses.visible);
 }
 const old=prepare(await load("fox"));dress(old,{characterId:"fox",color:"purple",hair:"buns",outfit:"armor",item:"crown"},"Idle");
 assert.equal(old.body.color.getHexString(),"9b6bff");assert.ok(old.items.Hair_buns.visible&&old.items.Outfit_armor.visible&&old.items.Item_crown.visible);
 console.log("PASS actual 3D material + face + hair + outfit + accessory customization/reset for all 32 scripture heroes and Classic Fox");
}finally{fs.rmSync(folder,{force:true,recursive:true})}
