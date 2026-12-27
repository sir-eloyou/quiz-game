// Sanity check for the generated character GLBs: node names, clips and triangle counts.
import { faceCode, faceNodes, features, signature } from "../src/lib/faces.ts";
import { AnimationMixer } from "three";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(__dirname, "../public/characters");
const IDS = [
  "fox",
  "panda",
  "dino",
  "robot",
  "cat",
  "penguin",
  "frog",
  "astronaut",
  "bunny",
  "bear",
  "bee",
  "mouse",
  "dragon",
  "deer",
  "shark",
  "owl",
  "lotus",
  "comet",
  "frost",
  "sun",
];
assert.equal(new Set(IDS.map((id) => faceCode(id))).size, IDS.length);
for (const id of IDS) assert.equal(faceCode(id, signature[id]), signature[id]);
const loader = new GLTFLoader();

function parseGlb(buf) {
  return new Promise((resolve, reject) =>
    loader.parse(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      "",
      resolve,
      reject,
    ),
  );
}

for (const id of IDS) {
  const buf = fs.readFileSync(path.join(DIR, `${id}.glb`));
  const gltf = await parseGlb(buf);
  const names = [];
  let tris = 0;
  gltf.scene.traverse((o) => {
    if (o.name) names.push(o.name);
    if (o.isMesh) {
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    }
  });
  const need = [
    ...[
      "spark",
      "wings",
      "nova",
      "comet",
      "mantle",
      "orbit",
      "puff",
      "ember",
    ].map((s) => "Reward_" + s),
    ...faceNodes(id),
    ...["Face", "Eye", "Iris", "Brow", "Nose", "Mouth"].flatMap((name, i) =>
      features[i].slice(1).map((_, n) => name + "_" + n),
    ),
    "Character",
    "Torso",
    "Head",
    "ArmL",
    "ArmR",
    "LegL",
    "LegR",
    "Grip",
    "Voice",
    "Smile",
    ...["L", "R"].flatMap((side) => [
      ...["Elbow", "Wrist", "Knee", "Ankle", "Thumb"].map(
        (part) => part + side,
      ),
      ...[0, 1, 2, 3].flatMap((n) => [
        "Finger" + side + n,
        "Knuckle" + side + n,
      ]),
    ]),
    "Item_hat",
    "Item_glasses",
    "Item_crown",
    "Item_halo",
    "Item_phones",
    "Hair_buns",
    "RibbonL",
    "RibbonR",
    "Hair_tails",
    "Hair_spikes",
    "Outfit_scarf",
    "Outfit_suit",
    "Outfit_armor",
    "Mood_sad",
    "Mood_normal",
    "Mood_happy",
  ];
  const missing = need.filter((n) => !names.includes(n));
  assert.deepEqual(missing, []);
  assert.equal(gltf.scene.getObjectByName("Grip").parent.name, "WristL");
  assert.ok(
    gltf.scene.getObjectByName("Grip").children.length > 0,
    id + " lacks a prop",
  );
  const sound = fs.readFileSync(path.join(DIR, "../audio/voices", id + ".mp3"));
  assert.ok(
    sound.length > 1000 && sound.subarray(0, 3).toString() === "ID3",
    id + " lacks speech",
  );
  // Evaluate each clip against the loaded scene, including after a rapid swap.
  const mixer = new AnimationMixer(gltf.scene);
  const pose = () => {
    const result = [];
    gltf.scene.traverse((node) =>
      result.push(...node.position, ...node.quaternion),
    );
    return result;
  };
  for (const name of [
    "Idle",
    "Cheer",
    "Top move",
    "Run",
    "Wave",
    "Win",
    "Bow",
    "Dance",
    "Backflip",
    "Sad",
    "Cheer",
  ]) {
    mixer.stopAllAction();
    const clip = gltf.animations.find((animation) => animation.name === name);
    assert.ok(clip, id + " lacks " + name);
    for (const side of [
      "RibbonL",
      "RibbonR",
      "ElbowL",
      "ElbowR",
      "WristL",
      "WristR",
      "KneeL",
      "KneeR",
      "AnkleL",
      "AnkleR",
    ]) {
      assert.ok(
        clip.tracks.some((track) => track.name === side + ".quaternion"),
        id + " missing " + side + " motion in " + name,
      );
    }
    assert.ok(
      clip.tracks.every((track) => track.values.every(Number.isFinite)),
      id + " invalid motion in " + name,
    );
    mixer.clipAction(clip).reset().play();
    mixer.update(0);
    const before = pose();
    mixer.update(0.32);
    assert.notDeepEqual(pose(), before, id + " did not move for " + name);
  }
  const anims = gltf.animations.map(
    (a) => `${a.name}(${a.duration}s,${a.tracks.length}t)`,
  );
  console.log(
    `${id}: ${(buf.byteLength / 1024).toFixed(1)}KB, ~${Math.round(tris)} tris, missing=[${missing.join(",")}], clips=${anims.join(" ")}`,
  );
}
