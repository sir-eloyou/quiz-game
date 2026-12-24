// Generate the shared hero rigs, wardrobe meshes and animations in public/characters/.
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
const sphere = new THREE.SphereGeometry(1, 24, 16);
const SPH = () => sphere;
const BOX = () => new THREE.BoxGeometry(1, 1, 1);
const CONE = (seg = 5) => new THREE.ConeGeometry(1, 1, seg);
const CYL = (seg = 12) => new THREE.CylinderGeometry(1, 1, 1, seg);

function mat(name, color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    name,
    color: new THREE.Color(color),
    roughness: 0.78,
    metalness: 0,
    flatShading: false,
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

  ell(torso, M.body, [0, 0.82, 0], [0.37, 0.423, 0.31]);
  if (opts.belly !== false) ell(torso, M.belly, [0, 0.78, 0.16], [0.29, 0.34, 0.24]);

  const head = new THREE.Group();
  head.name = "Head";
  head.position.set(0, 1.39, 0);
  torso.add(head);


  const armL = new THREE.Group();
  armL.name = "ArmL";
  armL.position.set(-0.366, 1.008, 0);
  armL.rotation.z = -0.2;
  torso.add(armL);
  const armR = new THREE.Group();
  armR.name = "ArmR";
  armR.position.set(0.366, 1.008, 0);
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
const SPECS = [
  ["fox", "#ff9f43", "#9d3529", "#ffcca4", "#24ced2"],
  ["panda", "#ff7eb6", "#352643", "#efaa87", "#f576b5"],
  ["dino", "#ff5d5d", "#392555", "#bc704d", "#efae37"],
  ["robot", "#4f8cff", "#97d7ff", "#ffcca4", "#4165ec"],
  ["cat", "#9b6bff", "#582782", "#f9ae92", "#ea65cc"],
  ["penguin", "#2ec4b6", "#152754", "#d08c62", "#32cafe"],
  ["frog", "#4fd06a", "#146155", "#ffd2ae", "#99ca36"],
  ["astronaut", "#ffd84d", "#ec6382", "#995138", "#55ddcd"],
  ["bunny", "#ff7eb6", "#e897cc", "#fdc6a9", "#814dce"],
  ["bear", "#ff9f43", "#542619", "#985239", "#f8b740"],
  ["bee", "#ffd84d", "#362139", "#c27d4e", "#56d0df"],
  ["mouse", "#4f8cff", "#868bb9", "#f3ac86", "#983cbb"],
  ["dragon", "#ff5d5d", "#241646", "#804631", "#ff8f42"],
  ["deer", "#4fd06a", "#854530", "#d58d67", "#3fa985"],
  ["shark", "#2ec4b6", "#154582", "#ffc398", "#31eada"],
  ["owl", "#9b6bff", "#593588", "#b86b48", "#ffe043"],
  ["lotus", "#ff7eb6", "#85234f", "#904435", "#4addd0"],
  ["comet", "#ff9f43", "#a22639", "#ffcaa7", "#6366ff"],
  ["frost", "#4f8cff", "#c4efff", "#a36344", "#289eca"],
  ["sun", "#ffd84d", "#e35829", "#ffbe92", "#38aba4"],
].map(([id, defaultColor, hair, skin, iris]) => ({id, defaultColor, hair, skin, iris}));

function buildHero(M, spec) {
  const {id} = spec;
  const rig = baseBody(M, {legMat:M.accent, belly:false});
  const {head, torso} = rig;
  const hair = mat("Hair", spec.hair);
  const skin = mat("Skin", spec.skin);
  const ink = mat("Ink", "#190f2b");
  const shine = new THREE.MeshBasicMaterial({name:"Sparkle", color:0xffffff});
  const iris = mat("Iris", spec.iris);
  const blush = mat("Blush", "#fa777b");
  const ball = (m,x,y,z,a,b,c,tilt=0) => ell(head,m,[x,y,z],[a,b,c],[0,0,tilt]);
  // Oversized hood, bangs, and inset face.
  ball(M.body,0,.25,-.06,.67,.61,.61);
  ball(hair,0,.22,.13,.59,.53,.51);
  ball(skin,0,.15,.29,.53,.445,.395);
  const eyes = new THREE.Group();
  eyes.name = "Eyes";
  eyes.position.y = .12;
  head.add(eyes);
  for (const s of [-1,1]) {
    const eye = (m,x,y,z,a,b,c) => ell(eyes,m,[s*x,y,z],[a,b,c],[0,s*.3,0]);
    eye(ink,.213,.01,.646,.118,.156,.036);
    eye(shine,.213,-.006,.65,.112,.141,.037);
    eye(ink,.204,0,.666,.092,.137,.036);
    eye(iris,.204,-.047,.68,.078,.082,.028);
    eye(ink,.204,.016,.694,.055,.094,.021);
    eye(shine,.168,.063,.72,.033,.038,.012);
    eye(shine,.243,-.067,.712,.016,.019,.01);
    ball(ink,s*.32,.22,.617,.062,.018,.018,s*.49);
    ball(blush,s*.34,-.006,.574,.068,.028,.023);
    ball(hair,s*.48,.2,.398,.099,.32,.131,s*.15);
    ball(hair,s*.369,.42,.44,.14,.238,.136,s*.56);
    ball(M.gold,s*.471,.312,.542,.022,.092,.02,-s*.66);
    // Animal silhouettes and headset details.
    if (id==="fox" || id==="cat") {
      const h = id==="fox" ? .5 : .34;
      for(const inset of [false,true])
        add(head,CONE(12),inset?M.belly:M.body,[s*.47,.73,inset?.125:0],
          inset?[.129,h*.65,.083]:[.233,h,.204],[0,0,-s*.4]);
    } else if (id==="panda" || id==="frog") {
      ball(id==="frog"?M.body:ink,s*.413,.705,0,.212,.204,.17);
      ball(id==="frog"?shine:blush,s*.413,.723,.116,.14,.132,.073);
      if(id==="frog") ball(ink,s*.413,.73,.18,.069,.07,.037);
    } else {
      ball(M.accent,s*.61,.2,0,.129,.226,.224);
      ball(M.gold,s*.67,.2,.023,.098,.166,.155);
      if(id==="robot"){
        ball(M.accent,s*.57,.617,0,.024,.253,.024,-s*.25);
        ball(iris,s*.624,.856,0,.084,.084,.084);
      }
    }
    const arm = s<0 ? rig.armL : rig.armR;
    ell(arm,M.accent,[0,-.387,0],[.134,.079,.134]);
    ell(arm,M.belly,[0,-.486,.043],[.116,.13,.115]);
    ell(torso,M.belly,[s*.121,.83,.293],[.017,.14,.019]);
    ell(torso,M.gold,[s*.121,.696,.3],[.034,.04,.036]);
  }
  if(id==="dino") for(const x of [-.32,0,.32])
    add(head,CONE(8),M.gold,[x,.87-x*x,0],[.14,.256,.14],[0,0,-x]);
  if(id==="penguin") ball(M.gold,0,.723,.342,.177,.065,.115);
  if(id==="astronaut") add(head,new THREE.TorusGeometry(.56,.067,10,48),M.belly,[0,.237,.335]);
  for(const x of [-.231,-.051,.145,.29])
    ball(hair,x,.506,.507-Math.abs(x)*.23,.129,.224+(x===-.051?.048:0),.146,x<0?-.54:.6);
  const group=(parent,name)=>{
    const node=new THREE.Group();
    node.name=name;
    parent.add(node);
    return node;
  };
  const normal=group(head,"Mood_normal"), happy=group(head,"Mood_happy"), sad=group(head,"Mood_sad");
  ell(normal,ink,[0,-.078,.63],[.084,.051,.02]);
  ell(normal,blush,[0,-.097,.645],[.055,.028,.011]);
  ell(happy,ink,[0,-.077,.636],[.117,.078,.027]);
  ell(happy,blush,[0,-.106,.656],[.08,.041,.015]);
  add(sad,new THREE.TorusGeometry(.058,.013,6,16,Math.PI),ink,[0,-.115,.654]);
  const buns=group(head,"Hair_buns"), tails=group(head,"Hair_tails"), spikes=group(head,"Hair_spikes");
  const armor=group(torso,"Outfit_armor"), suit=group(torso,"Outfit_suit"), scarf=group(torso,"Outfit_scarf");
  const phones=group(head,"Item_phones");
  add(group(head,"Item_halo"),new THREE.TorusGeometry(.39,.034,8,40),M.gold,[0,1.024,0],null,[1.42,0,0]);
  ell(armor,M.belly,[0,.77,.22],[.35,.25,.157]);
  add(armor,BOX(),iris,[0,.77,.386],[.15,.15,.04],[0,0,.785]);
  ell(suit,M.accent,[0,.78,.2],[.32,.27,.18]);
  add(suit,BOX(),M.belly,[0,.84,.38],[.19,.19,.03],[0,0,.785]);
  ell(suit,M.red,[0,.76,.41],[.053,.14,.024]);
  ell(scarf,M.red,[0,1,.05],[.47,.164,.423]);
  ell(scarf,M.red,[-.22,.795,.366],[.115,.302,.069],[0,0,-.24]);
  for(const s of [-1,1]){
    ell(sad,iris,[s*.25,-.035,.657],[.031,.067,.018]);
    ell(buns,hair,[s*.53,.48,.33],[.213,.211,.185]);
    ell(tails,hair,[s*.61,.006,.16],[.155,.55,.195],[0,0,s*.25]);
    ell(tails,M.red,[s*.56,.345,.238],[.152,.063,.14]);
    ell(phones,ink,[s*.69,.18,.149],[.14,.255,.225]);
    ell(phones,iris,[s*.73,.18,.198],[.112,.212,.212]);
    ell(armor,M.gold,[s*.395,.963,.146],[.197,.137,.19]);
    if(["bunny","bear","mouse"].includes(id)){
      const h=id==="bunny"?.378:.223,w=id==="mouse"?.273:.177;
      ball(id==="bear"?hair:M.body,s*.446,.719,0,w,h,.149,-s*.32);
      ball(blush,s*.446,.719,.115,w*.67,h*.74,.065,-s*.32);
    }
    if(id==="bee"){
      ball(ink,s*.31,.83,0,.033,.244,.03,-s*.53);
      ball(M.gold,s*.416,1,0,.101,.101,.101);
      ell(torso,shine,[s*.521,.897,-.27],[.192,.412,.123],[0,0,-s*.84]);
    }
    if(id==="deer"||id==="dragon"){
      add(head,CONE(8),id==="deer"?hair:M.gold,[s*.431,.818,0],[.113,.554,.114],[0,0,-s*.334]);
      if(id==="deer")ball(hair,s*.554,.856,0,.053,.164,.051,-s*.92);
      ball(M.body,s*.614,.556,0,.125,.239,.117,-s*1.07);
    }
    if(id==="owl"){
      ball(hair,s*.31,.63,.341,.303,.121,.12,s*.51);
      ball(M.gold,0,.59,.51,.061,.106,.054);
    }
    if(id==="comet")for(let i=0;i<3;i++)ball(i===1?M.red:M.gold,s*(.585+i*.068),.382+i*.122,.088,.092,.266,.086,-s*.93);
  }
  if(id==="shark") add(head,CONE(3),M.body,[0,.86,0],[.242,.48,.176],[0,0,-.28]);
  for(let i=-3;i<=3;i++){
    add(spikes,CONE(6),hair,[i*.139,.63-.018*i*i,.377],[.138,.38,.169],[0,0,-i*.27]);
    const a=i*.36;
    if(id==="lotus")ball(i%2?M.belly:blush,.54*Math.sin(a),.233+.54*Math.cos(a),.313,.116,.235,.095,-a);
    if(id==="frost"||id==="sun")add(head,id==="sun"?CONE(8):new THREE.OctahedronGeometry(1),id==="sun"?M.gold:iris,[.7*Math.sin(a),.231+.7*Math.cos(a),.157],[.119,id==="sun"?.33:.173,.129],[0,0,-a]);
  }
  ell(torso,M.accent,[0,1,0],[.46,.167,.398]);
  add(torso,BOX(),M.gold,[0,.962,.404],[.114,.114,.038],[0,0,.785]);
  ell(torso,M.accent,[0,.504,0],[.337,.128,.3]);
  addItems(head,M,{topY:.846,glassesY:.12,glassesZ:.755});
  head.getObjectByName("Item_glasses").scale.set(1.36,1.38,1);
  head.getObjectByName("Item_glasses").position.y=-.046;
  return rig;
}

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

  const wave = new THREE.AnimationClip("Wave", 1.2, [
    qTrack("ArmR", [0,.2,.4,.6,.8,1,1.2], [.2,2.7,1.8,2.7,1.8,2.7,.2].map(z=>[0,0,z])),
    qTrack("Head", wt, [0,.17,.1,.17,0].map(z=>[0,0,z])),
  ]);
  const bow = new THREE.AnimationClip("Bow",1.2, [
    qTrack("Head", wt, [0,.34,.56,.28,0].map(x=>[x,0,0])),
    qTrack("Torso", wt, [0,.18,.28,.18,0].map(x=>[x,0,0])),
    ...["ArmR","ArmL"].map((name,i)=>qTrack(name,wt,[0,.7,1,.7,0].map(x=>[-x,0,(i?-1:1)*.24]))),
  ]);
  const beat=[0,.15,.3,.45,.6,.75,.9,1.05,1.2];
  const swing=[0,1,0,-1,0,1,0,-1,0];
  const dance=new THREE.AnimationClip("Dance",1.2,[
    qTrack("Torso",beat,swing.map(v=>[0,.34*v,.16*v])),
    pTrack("Character",beat,swing.map(v=>[.14*v,.1*Math.abs(v),0])),
    ...[-1,1].flatMap(s=>[
      qTrack(s<0?"ArmL":"ArmR",beat,swing.map(v=>[-.3,0,s*1.31+v])),
      qTrack(s<0?"LegL":"LegR",beat,swing.map(v=>[-Math.max(0,s*v)*.85,0,.17*s]))
    ])
  ]);
  // Rotate about the body's center while the center follows a jump arc.
  const turn=beat.map(t=>-2*Math.PI*t/1.2);
  const flip=new THREE.AnimationClip("Backflip",1.2,[
    qTrack("Character",beat,turn.map(a=>[a,0,0])),
    pTrack("Character",beat,turn.map(a=>[0,1.2*(1-Math.cos(a))-.43*Math.sin(a/2),-1.2*Math.sin(a)])),
    ...["LegL","LegR"].map(n=>qTrack(n,wt,[0,-.67,-1,-.67,0].map(x=>[x,0,0])))
  ]);
  const sad=new THREE.AnimationClip("Sad",1.2,[
    qTrack("Head",wt,[0,.32,.23,.25,.16].map(x=>[x,0,0])),
    yTrack("Character",wt,[0,-.06,0,-.03,0])
  ]);
  return [idle, cheer, topMove, win, wave, bow, dance, flip, sad];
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
    const r = buildHero(M, spec);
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
