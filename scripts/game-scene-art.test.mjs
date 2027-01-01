import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
for(const mode of ["classic","race","boss","tug","bingo"]){
 const moving=readFileSync("public/game-scenes/"+mode+".svg","utf8");
 const still=readFileSync("public/game-scenes/"+mode+"-still.svg","utf8");
 assert.match(moving,/<svg[\s>]/);assert.match(moving,/@keyframes/);
 assert.doesNotMatch(still,/@keyframes/);
}
const tug=readFileSync("public/game-scenes/tug.svg","utf8");
for(const part of ["scene-tug-left","scene-tug-right","scene-rope"])assert.ok(tug.includes(part));
const hero=readFileSync("src/components/RaceHero.tsx","utf8");
assert.match(hero,/\(\) => event.current/);
console.log("PASS scene assets and stable hero event binding");
