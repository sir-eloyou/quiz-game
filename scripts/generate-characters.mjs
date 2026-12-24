// Generates the 8 low-poly quiz characters as .glb files in public/characters/.
// Every character shares the same rig and the same 4 animation clips:
// Idle (loop), Cheer (once), Top move (once), Win (loop).
// Run: node scripts/generate-characters.mjs
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/characters");

// Minimal FileReader polyfill for Node, used by GLTFExporter's binary path.
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = `data:application/octet-stream;base64,${Buffer.from(buf).toString("base64")}`;
        if (this.onloadend) this.onloadend();
      });
    }
  };
}

// ---------------------------------------------------------------------------
// Geometry and material helpers
// ---------------------------------------------------------------------------
const SPH = (w = 10, h = 7) => new THREE.SphereGeometry(1, w, h);
const BOX = () => new THREE.BoxGeometry(1, 1, 1);
const CONE = (seg = 5) => new THREE.ConeGeometry(1, 1, seg);
const CYL = (seg = 12) => new THREE.CylinderGeometry(1, 1, 1, seg);

function mat(name, color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    name,
    color: new THREE.Color(color),
    roughness: 0.78,
    metalness: 0,
    flatShading: true,
    ...opts,
  });
}

function add(parent, geo, material, pos, scale, rot) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  parent.add(m);
  return m;
}

// Ellipsoid from a unit sphere: pos = center, scale = radii.
const ell = (parent, material, pos, scale, rot, geo = SPH()) => add(parent, geo, material, pos, scale, rot);

// ---------------------------------------------------------------------------
// Shared body rig
// ---------------------------------------------------------------------------
function baseBody(M, opts = {}) {
  const armMat = opts.armMat ?? M.body;
  const legMat = opts.legMat ?? M.body;
  const footMat = opts.footMat ?? M.belly;

  const root = new THREE.Group();
  root.name = "Character";

  // Torso carries the upper body (body, head, arms, tail). Legs stay on root.
  const torso = new THREE.Group();
  torso.name = "Torso";
  root.add(torso);

  ell(torso, M.body, [0, 0.82, 0], [0.43, 0.47, 0.36]);
  if (opts.belly !== false) ell(torso, M.belly, [0, 0.78, 0.16], [0.29, 0.34, 0.24]);

  const head = new THREE.Group();
  head.name = "Head";
  head.position.set(0, 1.45, 0);
  torso.add(head);
  ell(head, M.body, [0, 0.3, 0], [0.46, 0.42, 0.42]);

  const armL = new THREE.Group();
  armL.name = "ArmL";
  armL.position.set(-0.44, 1.08, 0);
  armL.rotation.z = -0.2;
  torso.add(armL);
  const armR = new THREE.Group();
  armR.name = "ArmR";
  armR.position.set(0.44, 1.08, 0);
  armR.rotation.z = 0.2;
  torso.add(armR);
  ell(armL, armMat, [0, -0.26, 0], [0.14, 0.3, 0.14]);
  ell(armR, armMat, [0, -0.26, 0], [0.14, 0.3, 0.14]);

  const legL = new THREE.Group();
  legL.name = "LegL";
  legL.position.set(-0.19, 0.5, 0);
  root.add(legL);
  const legR = new THREE.Group();
  legR.name = "LegR";
  legR.position.set(0.19, 0.5, 0);
  root.add(legR);
  for (const leg of [legL, legR]) ell(leg, legMat, [0, -0.18, 0], [0.15, 0.22, 0.16]);
  const footScale = opts.footScale ?? [0.17, 0.1, 0.22];
  const footZ = opts.footZ ?? 0.06;
  ell(legL, footMat, [0, -0.36, footZ], footScale);
  ell(legR, footMat, [0, -0.36, footZ], footScale);

  return { root, torso, head, armL, armR, legL, legR };
}

function eyePair(head, M, xs = 0.155, y = 0.37, z = 0.375, r = 0.06) {
  for (const s of [-1, 1]) {
    ell(head, M.accent, [s * xs, y, z], [r, r * 1.25, r * 0.75], null, SPH(8, 6));
    ell(head, M.belly, [s * xs - r * 0.32, y + r * 0.38, z + r * 0.55], [r * 0.3, r * 0.3, r * 0.2], null, SPH(6, 4));
  }
}

// Wearable items live under the Head node so they follow every animation.
function addItems(head, M, o = {}) {
  const ty = o.topY ?? 0.7;
  const tz = o.topZ ?? 0.02;
  const gy = o.glassesY ?? 0.375;
  const gz = o.glassesZ ?? 0.44;

  const hat = new THREE.Group();
  hat.name = "Item_hat";
  head.add(hat);
  ell(hat, M.red, [0, ty, tz], [0.33, 0.055, 0.33], null, CYL(14)); // brim
  ell(hat, M.red, [0, ty + 0.15, tz], [0.255, 0.27, 0.255], null, CYL(14)); // crown
  ell(hat, M.accent, [0, ty + 0.055, tz], [0.26, 0.06, 0.26], null, CYL(14)); // band

  const glasses = new THREE.Group();
  glasses.name = "Item_glasses";
  head.add(glasses);
  for (const s of [-1, 1]) {
    add(glasses, new THREE.TorusGeometry(0.115, 0.026, 6, 14), M.accent, [s * 0.16, gy, gz]);
    add(glasses, BOX(), M.accent, [s * 0.305, gy, gz - 0.035], [0.09, 0.03, 0.03]);
  }
  add(glasses, BOX(), M.accent, [0, gy, gz], [0.1, 0.032, 0.032]);

  const crown = new THREE.Group();
  crown.name = "Item_crown";
  head.add(crown);
  const cy = ty + 0.035;
  ell(crown, M.gold, [0, cy, tz], [0.225, 0.1, 0.225], null, CYL(12));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI;
    ell(crown, M.gold, [Math.sin(a) * 0.175, cy + 0.115, tz + Math.cos(a) * 0.175], [0.062, 0.15, 0.062], null, CONE(4));
  }
  ell(crown, M.red, [0, cy, tz + 0.235], [0.045, 0.045, 0.03], null, SPH(6, 5));
}

// ---------------------------------------------------------------------------
// Character builders
// ---------------------------------------------------------------------------
function buildFox(M) {
  const r = baseBody(M);
  const { head, torso } = r;
  eyePair(head, M, 0.175, 0.4, 0.36, 0.058);
  // ears
  for (const s of [-1, 1]) {
    ell(head, M.body, [s * 0.25, 0.7, 0.0], [0.17, 0.34, 0.14], [0, 0, -s * 0.2], CONE(5));
    ell(head, M.belly, [s * 0.24, 0.68, 0.07], [0.085, 0.19, 0.055], [0, 0, -s * 0.2], CONE(5));
  }
  // snout
  ell(head, M.belly, [0, 0.21, 0.36], [0.2, 0.14, 0.2]);
  ell(head, M.accent, [0, 0.25, 0.545], [0.055, 0.045, 0.05], null, SPH(7, 5));
  // bushy tail
  ell(torso, M.body, [0, 0.66, -0.44], [0.19, 0.19, 0.38], [0.6, 0, 0]);
  ell(torso, M.belly, [0, 0.86, -0.71], [0.13, 0.13, 0.13]);
  return r;
}

function buildPanda(M) {
  const r = baseBody(M, { armMat: M.accent, legMat: M.accent });
  const { head } = r;
  // ears
  for (const s of [-1, 1]) ell(head, M.accent, [s * 0.31, 0.64, -0.02], [0.165, 0.165, 0.12]);
  // eye patches
  for (const s of [-1, 1]) ell(head, M.accent, [s * 0.17, 0.38, 0.35], [0.12, 0.15, 0.06], [0, 0, s * 0.28]);
  eyePair(head, M, 0.16, 0.385, 0.4, 0.05);
  // muzzle
  ell(head, M.belly, [0, 0.21, 0.37], [0.16, 0.115, 0.12]);
  ell(head, M.accent, [0, 0.25, 0.475], [0.05, 0.04, 0.045], null, SPH(7, 5));
  return r;
}

function buildDino(M) {
  const r = baseBody(M);
  const { head, torso } = r;
  eyePair(head, M, 0.2, 0.43, 0.35, 0.055);
  // snout
  ell(head, M.body, [0, 0.2, 0.37], [0.26, 0.17, 0.22]);
  for (const s of [-1, 1]) ell(head, M.accent, [s * 0.07, 0.26, 0.575], [0.026, 0.022, 0.022], null, SPH(6, 4));
  // head spikes
  ell(head, M.extra, [0, 0.72, 0.0], [0.11, 0.24, 0.09], [-0.15, 0, 0], CONE(5));
  ell(head, M.extra, [0, 0.62, -0.2], [0.1, 0.21, 0.085], [-0.6, 0, 0], CONE(5));
  ell(head, M.extra, [0, 0.48, -0.36], [0.09, 0.18, 0.08], [-1.0, 0, 0], CONE(5));
  // back spikes
  ell(torso, M.extra, [0, 1.26, -0.16], [0.12, 0.24, 0.1], [-0.35, 0, 0], CONE(5));
  ell(torso, M.extra, [0, 1.04, -0.32], [0.12, 0.24, 0.1], [-0.7, 0, 0], CONE(5));
  ell(torso, M.extra, [0, 0.78, -0.35], [0.11, 0.22, 0.09], [-1.0, 0, 0], CONE(5));
  // tail with spike
  ell(torso, M.body, [0, 0.6, -0.5], [0.16, 0.16, 0.42], [0.35, 0, 0]);
  ell(torso, M.extra, [0, 0.84, -0.84], [0.08, 0.18, 0.07], [-1.1, 0, 0], CONE(5));
  return r;
}

function buildRobot(M) {
  const r = baseBody(M);
  const { head, torso, armL, armR } = r;
  // visor with glowing eyes
  ell(head, M.accent, [0, 0.38, 0.39], [0.56, 0.18, 0.1], null, BOX());
  for (const s of [-1, 1]) ell(head, M.extra, [s * 0.13, 0.385, 0.435], [0.045, 0.05, 0.035], null, SPH(7, 5));
  // mouth
  ell(head, M.accent, [0, 0.16, 0.395], [0.24, 0.045, 0.06], null, BOX());
  // antenna
  ell(head, M.accent, [0, 0.83, 0], [0.022, 0.24, 0.022], null, CYL(6));
  ell(head, M.extra, [0, 0.97, 0], [0.07, 0.07, 0.07], null, SPH(7, 5));
  // ear bolts
  for (const s of [-1, 1]) ell(head, M.accent, [s * 0.47, 0.3, 0], [0.09, 0.045, 0.09], [0, 0, Math.PI / 2], CYL(8));
  // hands
  ell(armL, M.accent, [0, -0.5, 0], [0.1, 0.1, 0.1], null, SPH(8, 6));
  ell(armR, M.accent, [0, -0.5, 0], [0.1, 0.1, 0.1], null, SPH(8, 6));
  // chest panel with buttons
  ell(torso, M.belly, [0, 0.9, 0.32], [0.32, 0.24, 0.08], null, BOX());
  ell(torso, M.extra, [-0.07, 0.93, 0.37], [0.04, 0.04, 0.03], null, SPH(6, 4));
  ell(torso, M.accent, [0.01, 0.93, 0.37], [0.04, 0.04, 0.03], null, SPH(6, 4));
  ell(torso, M.red, [0.09, 0.93, 0.37], [0.04, 0.04, 0.03], null, SPH(6, 4));
  return r;
}

function buildCat(M) {
  const r = baseBody(M);
  const { head, torso } = r;
  eyePair(head, M, 0.16, 0.38, 0.365, 0.06);
  for (const s of [-1, 1]) {
    ell(head, M.body, [s * 0.24, 0.69, 0.0], [0.165, 0.28, 0.13], [0, 0, -s * 0.16], CONE(5));
    ell(head, M.belly, [s * 0.23, 0.675, 0.06], [0.08, 0.16, 0.05], [0, 0, -s * 0.16], CONE(5));
  }
  // muzzle, nose, whiskers
  ell(head, M.belly, [0, 0.22, 0.36], [0.17, 0.12, 0.14]);
  ell(head, M.pink, [0, 0.26, 0.49], [0.045, 0.038, 0.035], null, SPH(7, 5));
  for (const s of [-1, 1]) {
    ell(head, M.accent, [s * 0.36, 0.25, 0.33], [0.2, 0.02, 0.02], [0, 0, s * 0.12], BOX());
    ell(head, M.accent, [s * 0.35, 0.18, 0.32], [0.19, 0.02, 0.02], [0, 0, -s * 0.1], BOX());
  }
  // upright tail
  ell(torso, M.body, [0, 0.92, -0.48], [0.11, 0.4, 0.11], [-0.25, 0, 0]);
  ell(torso, M.belly, [0, 1.3, -0.58], [0.085, 0.085, 0.085]);
  return r;
}

function buildPenguin(M) {
  const r = baseBody(M, { footMat: M.extra });
  const { head, torso } = r;
  // big white front and face
  ell(torso, M.belly, [0, 0.78, 0.1], [0.33, 0.42, 0.29]);
  ell(head, M.belly, [0, 0.25, 0.22], [0.3, 0.26, 0.22]);
  eyePair(head, M, 0.145, 0.37, 0.42, 0.055);
  // beak
  ell(head, M.extra, [0, 0.24, 0.5], [0.1, 0.22, 0.09], [Math.PI / 2, 0, 0], CONE(6));
  return r;
}

function buildFrog(M) {
  const r = baseBody(M, { belly: false, footScale: [0.18, 0.1, 0.26], footZ: 0.08 });
  const { head, torso } = r;
  // big pale belly
  ell(torso, M.belly, [0, 0.72, 0.18], [0.32, 0.3, 0.24]);
  // eye bumps on top of the head
  for (const s of [-1, 1]) {
    ell(head, M.body, [s * 0.2, 0.64, 0.06], [0.155, 0.155, 0.155]);
    ell(head, M.belly, [s * 0.2, 0.665, 0.15], [0.105, 0.105, 0.1]);
    ell(head, M.accent, [s * 0.2, 0.67, 0.225], [0.055, 0.068, 0.04], null, SPH(8, 6));
    ell(head, M.belly, [s * 0.2 - 0.018, 0.69, 0.255], [0.018, 0.018, 0.012], null, SPH(6, 4));
  }
  // wide mouth
  ell(head, M.accent, [0, 0.14, 0.395], [0.34, 0.03, 0.06], null, BOX());
  return r;
}

function buildAstronaut(M) {
  const r = baseBody(M);
  const { head, torso } = r;
  // bubble helmet (slightly larger than the head)
  ell(head, M.body, [0, 0.3, 0], [0.5, 0.46, 0.46]);
  // neck ring
  ell(head, M.belly, [0, -0.08, 0], [0.34, 0.08, 0.34], null, CYL(14));
  // visor
  ell(head, M.accent, [0, 0.32, 0.26], [0.34, 0.26, 0.23]);
  // glowing eyes on the visor
  for (const s of [-1, 1]) ell(head, M.extra, [s * 0.13, 0.34, 0.47], [0.045, 0.055, 0.035], null, SPH(7, 5));
  // visor shine
  ell(head, M.belly, [-0.18, 0.44, 0.44], [0.1, 0.05, 0.025], [0, 0, 0.5]);
  // backpack
  ell(torso, M.accent, [0, 0.9, -0.44], [0.46, 0.5, 0.22], null, BOX());
  ell(torso, M.extra, [0, 1.02, -0.56], [0.28, 0.08, 0.03], null, BOX());
  // chest panel
  ell(torso, M.belly, [0, 0.88, 0.33], [0.3, 0.2, 0.07], null, BOX());
  ell(torso, M.accent, [-0.06, 0.9, 0.37], [0.035, 0.035, 0.025], null, SPH(6, 4));
  ell(torso, M.extra, [0.04, 0.9, 0.37], [0.035, 0.035, 0.025], null, SPH(6, 4));
  // gloves
  ell(r.armL, M.belly, [0, -0.5, 0], [0.105, 0.105, 0.105]);
  ell(r.armR, M.belly, [0, -0.5, 0], [0.105, 0.105, 0.105]);
  return r;
}

const SPECS = [
  { id: "fox", defaultColor: "#ff9f43", extra: "#fff1dc", build: buildFox, itemOpts: {} },
  { id: "panda", defaultColor: "#ff7eb6", extra: "#fff1dc", build: buildPanda, itemOpts: {} },
  { id: "dino", defaultColor: "#ff5d5d", extra: "#ffd84d", build: buildDino, itemOpts: {} },
  { id: "robot", defaultColor: "#4f8cff", extra: "#ffe066", build: buildRobot, itemOpts: { topY: 0.68 } },
  { id: "cat", defaultColor: "#9b6bff", extra: "#ff9fc4", build: buildCat, itemOpts: {} },
  { id: "penguin", defaultColor: "#2ec4b6", extra: "#ff9f43", build: buildPenguin, itemOpts: {} },
  { id: "frog", defaultColor: "#4fd06a", extra: "#ffd84d", build: buildFrog, itemOpts: {} },
  { id: "astronaut", defaultColor: "#ffd84d", extra: "#9fe8ff", build: buildAstronaut, itemOpts: { topY: 0.75, glassesZ: 0.51, glassesY: 0.33 } },
];

// ---------------------------------------------------------------------------
// Animation clips
// ---------------------------------------------------------------------------
const qt = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

function qTrack(node, times, eulers) {
  const values = [];
  for (const e of eulers) {
    const q = qt(e[0], e[1], e[2]);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${node}.quaternion`, times, values);
}

function pTrack(node, times, vecs) {
  const values = [];
  for (const v of vecs) values.push(v[0], v[1], v[2]);
  return new THREE.VectorKeyframeTrack(`${node}.position`, times, values);
}

function yTrack(node, times, ys) {
  return pTrack(node, times, ys.map((y) => [0, y, 0]));
}

function spinTrack(node, times, angles) {
  const values = [];
  for (const a of angles) {
    const q = qt(0, a, 0);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${node}.quaternion`, times, values);
}

function buildClips() {
  // Idle: 2.4 s loop, soft breathing and arm sway.
  const it = [0, 0.6, 1.2, 1.8, 2.4];
  const idle = new THREE.AnimationClip("Idle", 2.4, [
    yTrack("Torso", it, [0, 0.035, 0, 0.035, 0]),
    qTrack("ArmL", it, [[0, 0, -0.3], [0, 0, -0.12], [0, 0, -0.3], [0, 0, -0.12], [0, 0, -0.3]]),
    qTrack("ArmR", it, [[0, 0, 0.3], [0, 0, 0.12], [0, 0, 0.3], [0, 0, 0.12], [0, 0, 0.3]]),
    qTrack("Head", it, [[0, 0, 0], [0.03, 0.1, 0.03], [0.03, 0, -0.02], [0.03, -0.1, 0.03], [0, 0, 0]]),
  ]);

  // Cheer: 1.5 s once, two happy hops with arms up.
  const ct = [0, 0.12, 0.4, 0.68, 0.92, 1.18, 1.5];
  const cheer = new THREE.AnimationClip("Cheer", 1.5, [
    yTrack("Character", ct, [0, -0.06, 0.38, 0, 0.26, 0, 0]),
    qTrack("Torso", ct, [[0, 0, 0], [0.1, 0, 0], [-0.05, 0, 0], [0.06, 0, 0], [-0.04, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
    qTrack("ArmL", [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5], [[0, 0, -0.2], [0, 0, -2.35], [0, 0, -2.05], [0, 0, -2.4], [0, 0, -2.05], [0, 0, -2.35], [0, 0, -2.1]]),
    qTrack("ArmR", [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5], [[0, 0, 0.2], [0, 0, 2.35], [0, 0, 2.05], [0, 0, 2.4], [0, 0, 2.05], [0, 0, 2.35], [0, 0, 2.1]]),
    qTrack("LegL", ct, [[0, 0, 0], [0.25, 0, 0], [-0.15, 0, 0], [0, 0, 0], [0.2, 0, 0], [0, 0, 0], [0, 0, 0]]),
    qTrack("LegR", ct, [[0, 0, 0], [-0.25, 0, 0], [0.15, 0, 0], [0, 0, 0], [-0.2, 0, 0], [0, 0, 0], [0, 0, 0]]),
  ]);

  // Top move: 3.0 s once, big jump with a full spin, second hop, arms up, settle.
  const stab = [0, 0.12, 0.45, 0.8, 0.95, 1.35, 1.75, 2.25, 3.0];
  const spinT = [0, 0.15];
  const spinA = [0, 0];
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    spinT.push(0.15 + (i * (0.82 - 0.15)) / steps);
    spinA.push((i / steps) * Math.PI * 2);
  }
  spinT.push(3.0);
  spinA.push(Math.PI * 2);
  const topMove = new THREE.AnimationClip("Top move", 3.0, [
    yTrack("Character", stab, [0, -0.08, 0.55, 0, -0.06, 0.38, 0, 0, 0]),
    spinTrack("Character", spinT, spinA),
    qTrack("Torso", stab, [[0, 0, 0], [0.12, 0, 0], [-0.08, 0, 0], [0.05, 0, 0], [0.1, 0, 0], [-0.06, 0, 0], [0.04, 0, 0], [0, 0, 0], [0, 0, 0]]),
    qTrack("ArmL", [0, 0.3, 0.82, 1.1, 1.35, 1.75, 2.3, 3.0], [[0, 0, -0.2], [0, 0, -2.5], [0, 0, -2.3], [0, 0, -2.5], [0, 0, -2.0], [0, 0, -2.5], [0, 0, -2.5], [0, 0, -0.2]]),
    qTrack("ArmR", [0, 0.3, 0.82, 1.1, 1.35, 1.75, 2.3, 3.0], [[0, 0, 0.2], [0, 0, 2.5], [0, 0, 2.3], [0, 0, 2.5], [0, 0, 2.0], [0, 0, 2.5], [0, 0, 2.5], [0, 0, 0.2]]),
    qTrack("LegL", stab, [[0, 0, 0], [0.2, 0, 0], [-0.3, 0, 0], [0, 0, 0], [0.15, 0, 0], [-0.25, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    qTrack("LegR", stab, [[0, 0, 0], [-0.2, 0, 0], [0.3, 0, 0], [0, 0, 0], [-0.15, 0, 0], [0.25, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    qTrack("Head", [0, 0.45, 0.8, 1.35, 1.75, 3.0], [[0, 0, 0], [0, 0, 0.1], [0, 0, 0], [0, 0, -0.1], [0, 0, 0], [0, 0, 0]]),
  ]);

  // Win: 1.2 s loop, happy bouncing with waving arms.
  const wt = [0, 0.3, 0.6, 0.9, 1.2];
  const win = new THREE.AnimationClip("Win", 1.2, [
    yTrack("Character", wt, [0, 0.3, 0, 0.3, 0]),
    qTrack("Torso", wt, [[0, 0, 0], [0, 0, 0.08], [0, 0, 0], [0, 0, -0.08], [0, 0, 0]]),
    qTrack("ArmL", wt, [[0, 0, -2.4], [0, 0, -1.9], [0, 0, -2.4], [0, 0, -1.9], [0, 0, -2.4]]),
    qTrack("ArmR", wt, [[0, 0, 2.4], [0, 0, 1.9], [0, 0, 2.4], [0, 0, 1.9], [0, 0, 2.4]]),
    qTrack("Head", wt, [[0, 0, 0], [0, 0, -0.08], [0, 0, 0], [0, 0, 0.08], [0, 0, 0]]),
    qTrack("LegL", wt, [[0, 0, 0], [-0.15, 0, 0], [0, 0, 0], [0.15, 0, 0], [0, 0, 0]]),
    qTrack("LegR", wt, [[0, 0, 0], [0.15, 0, 0], [0, 0, 0], [-0.15, 0, 0], [0, 0, 0]]),
  ]);

  return [idle, cheer, topMove, win];
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------
function materialsFor(spec) {
  return {
    body: mat("Body", spec.defaultColor),
    belly: mat("Belly", "#fff1dc"),
    accent: mat("Accent", "#29263f"),
    extra: mat("Extra", spec.extra),
    gold: mat("ItemGold", "#ffd24a"),
    red: mat("ItemRed", "#ff4d6d"),
    pink: mat("ItemPink", spec.extra),
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const exporter = new GLTFExporter();
  const clips = buildClips();

  for (const spec of SPECS) {
    const M = materialsFor(spec);
    const r = spec.build(M);
    addItems(r.head, M, spec.itemOpts);
    // Put the feet on the ground plane.
    r.root.position.y = -0.03;

    const glb = await exporter.parseAsync(r.root, { binary: true, animations: clips, onlyVisible: true });
    const file = path.join(OUT_DIR, `${spec.id}.glb`);
    fs.writeFileSync(file, Buffer.from(glb));
    console.log(`${spec.id}.glb: ${(glb.byteLength / 1024).toFixed(1)} KB`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
