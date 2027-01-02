import test from "node:test";
import assert from "node:assert/strict";
import {parseJoinEntry} from "../src/lib/joinEntry.ts";
const id="123e4567-e89b-12d3-a456-426614174000";
test("recognizes game, quiz and class codes without external navigation",()=>{
 assert.deepEqual(parseJoinEntry("k7f3qx"),{kind:"short",value:"K7F3QX"});
 assert.deepEqual(parseJoinEntry("1000001"),{kind:"room",value:"1000001"});
 assert.deepEqual(parseJoinEntry(id),{kind:"id",value:id});
 assert.deepEqual(parseJoinEntry("https://covenantquest.vercel.app/library#invite="+id),{kind:"invite",value:id});
 assert.equal(parseJoinEntry("https://quiz-game-gold.vercel.app/library#quiz="+id),null);
 assert.deepEqual(parseJoinEntry("https://covenantquest.vercel.app/library#quiz="+id),{kind:"quiz",value:id});
 assert.deepEqual(parseJoinEntry("https://covenantquest.vercel.app/join?code=K7F3QX"),{kind:"short",value:"K7F3QX"});
 assert.equal(parseJoinEntry("https://evil.example/library#invite="+id),null);
 assert.equal(parseJoinEntry("not a code"),null);
});
