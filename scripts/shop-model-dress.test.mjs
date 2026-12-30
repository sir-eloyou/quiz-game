import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {createJiti} from "jiti";
import path from "node:path";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {SHOP_ITEMS} from "../src/lib/shopCatalog.ts";
globalThis.ProgressEvent??=class {constructor(type,data){this.type=type;Object.assign(this,data)}};
const jiti=createJiti(import.meta.url,{alias:{"@":path.resolve("src")}});
const {prepare,dress}=await jiti.import("../src/components/heroRig.ts");
const {characterDefaultColor}=await jiti.import("../src/lib/characters.ts");
const loader=new GLTFLoader();
const files=readdirSync("public/characters").filter(n=>n.endsWith(".glb"));assert.equal(files.length,52);let n=0;
for(const filename of files){
 const hero=filename.slice(0,-4),buf=readFileSync("public/characters/"+filename);
 const scene=await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),"");
 const model=prepare(scene,true),look={characterId:hero,color:characterDefaultColor(hero),item:"none"};
 for(const id of [...SHOP_ITEMS.map(x=>x.id),"spark","wings","nova"]){
   dress(model,{...look,rewards:id},"Idle");
   const selected=model.items["Reward_"+id];
   assert.ok(selected?.visible,hero+" visible "+id);
   assert.ok(Object.entries(model.items).filter(([k])=>k.startsWith("Reward_")&&k!=="Reward_"+id).every(([,v])=>!v.visible),hero+" no unintended reward");
   dress(model,{...look},"Idle");
   assert.equal(selected.visible,false,hero+" removes "+id);
   n++;
 }
 model.materials.forEach(m=>m.dispose());
}
console.log("PASS "+n+" actual GLTF prepare/dress selected visibility, other reward hiding and unequip checks across 52 heroes");
