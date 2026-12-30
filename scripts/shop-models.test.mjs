import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {SHOP_ITEMS} from "../src/lib/shopCatalog.ts";
const files=readdirSync("public/characters").filter(n=>n.endsWith(".glb"));
assert.equal(files.length,52);let combos=0;
for(const filename of files){
 const data=readFileSync("public/characters/"+filename);const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
 const nodes=json.nodes;
 for(const id of [...SHOP_ITEMS.map(x=>x.id),"spark","wings","nova"]){
  const targets=nodes.filter(n=>n.name==="Reward_"+id);
  assert.equal(targets.length,1,filename+" exact reward anchor "+id);
  const root=targets[0];assert.ok(root.children?.length,filename+" reward geometry "+id);
  assert.ok(root.children.some(n=>nodes[n].mesh!==undefined),filename+" visible mesh "+id);
  combos++;
 }
}
console.log("PASS "+files.length+" generated GLBs × 20 effects / items = "+combos+" unique populated mesh anchors; actual visual proof separate");
