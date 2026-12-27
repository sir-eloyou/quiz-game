import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import {createHash} from "node:crypto";
test("bundled real crowd recording matches approved public-domain audition",{concurrency:false},()=>{
 const bytes=readFileSync(new URL("../public/audio/stadium-applause.mp3",import.meta.url));
 assert.equal(createHash("sha256").update(bytes).digest("hex"),"3751545d8b3e4194ef8afb108cc496a49b307042e3cd066c2ac53e4e9a509522");
 assert.ok(bytes.length===186870);
 const credits=readFileSync(new URL("../public/audio/stadium-applause.LICENSE.txt",import.meta.url),"utf8");
 assert.match(credits,/starlite/);assert.match(credits,/public domain/i);assert.match(credits,/Clapping_hurray.ogg/);
});
