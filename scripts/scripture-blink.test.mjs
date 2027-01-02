import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SCRIPTURE_HEROES, SCRIPTURE_MASTERY_HEROES } from "../src/lib/scriptureHeroes.ts";
import { SCRIPTURE_BLINK_PERIOD_MS as period, scriptureBlinkOffset, scriptureBlinkScale } from "../src/lib/heroBlink.ts";
import { ScripturePicture } from "../src/components/ScripturePicture.tsx";

const heroes = [...SCRIPTURE_HEROES, ...SCRIPTURE_MASTERY_HEROES];
test("every Scripture portrait has eye-only open and closed layers and a stable phase", () => {
  assert.ok(heroes.length >= 30);
  assert.equal(new Set(heroes.map(h => h.id)).size, heroes.length);
  assert.ok(new Set(heroes.map(h => scriptureBlinkOffset(h.id))).size > 20);
  for (const hero of heroes) {
    const html = renderToStaticMarkup(createElement(ScripturePicture, { hero }));
    assert.ok(html.includes('data-scripture-hero="' + hero.id + '"'), hero.id);
    assert.match(html, /class="cq-scripture-eyes-open"/, hero.id);
    assert.match(html, /class="cq-scripture-eyes-closed"/, hero.id);
    const offset = scriptureBlinkOffset(hero.id);
    assert.equal(scriptureBlinkScale(-offset + period * .5, hero.id), 1);
    assert.ok(scriptureBlinkScale(-offset + period * .92, hero.id) < .05, hero.id);
    assert.ok(Math.abs(scriptureBlinkScale(100, hero.id) - scriptureBlinkScale(100 + period, hero.id)) < 1e-8);
  }
});
test("CSS and 3D timing keep a visible closed hold and respect reduced motion", () => {
  const css = readFileSync("src/app/scripture-blink.css", "utf8");
  assert.match(css, /4\.4s linear infinite/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /91%, 94%/);
  assert.match(readFileSync("src/components/Character3D.tsx", "utf8"), /scriptureBlinkScale\(t \* 1000, characterId\)/);
});
test("generated Scripture GLBs contain an Eyes rig for every hero", { skip: !process.env.CHECK_SCRIPTURE_GLB }, () => {
  for (const hero of heroes) {
    const path = "public/characters/" + hero.id + ".glb";
    assert.ok(existsSync(path), path);
    const bytes = readFileSync(path);
    assert.equal(bytes.toString("utf8",0,4), "glTF");
    const json = JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
    assert.ok(json.nodes.some(n => n.name === "Eyes"), hero.id);
  }
});
