// Generate the shared hero rigs, wardrobe meshes and animations in public/characters/.
// Run: node scripts/generate-characters.mjs
import * as THREE from "three";
import { addShopRewards } from "./shop-reward-rigs.mjs";
import { buildScriptureHero, scriptureClips } from "./scripture-hero-rigs.mjs";
import { SCRIPTURE_HEROES,SCRIPTURE_MASTERY_HEROES } from "../src/lib/scriptureHeroes.ts";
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
const sphere = new THREE.SphereGeometry(1, 18, 12);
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
// Loft oval cross-sections from the bottom up for cloth folds and hair tips.
// Each ring is [height, x, z, half width, half depth].
function loft(parent, material, rings, folds = 0) {
  const vertices = [], index = [], uv=[], n = 32;
  rings.forEach(([y,x,z,w,d],i) => {
    for (let j=0;j<n;j++) {
      const angle=j*2*Math.PI/n, r=1+folds*Math.cos(8*angle+i*.24);
      vertices.push(x+w*r*Math.sin(angle),y,z+d*r*Math.cos(angle));
      uv.push(j/n,y);
      const a=i*n+j,b=i*n+(j+1)%n;
      if(i)index.push(a-n,b-n,a,a,b-n,b);
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return add(parent,geo,material,[0,0,0]);
}

// Small jointed hands. Local +Z faces the viewer. The left hand curls
// around the prop handle, the right hand opens for the wave.
const detailSphere = new THREE.SphereGeometry(1,10,7);
function hands(wrist,side,skin,rig){
  const grip=side==="L", sign=grip?-1:1;
  const joint=(p,name,x,y,z)=>{
    const part=new THREE.Group();
    part.name=name;part.position.set(x,y,z);p.add(part);return part;
  };
  const part=(p,pos,size,tilt=0)=>ell(p,skin,pos,size,[tilt,0,0],detailSphere);
  part(wrist,[0,-.049,0],[.067,.078,.041]);
  const thumb=joint(wrist,"Thumb"+side,-sign*.052,-.042,.014);
  thumb.rotation.z=-sign*(grip?.38:.72);
  part(thumb,[0,-.018,.016],[.026,.042,.025],-.4);
  part(thumb,[grip?sign*.023:0,-.052,.046],[.022,.035,.022],-.85);
  for(let j=0;j<4;j++){
    const finger=joint(wrist,"Finger"+side+j,sign*(j-1.5)*.031,-.092+Math.abs(j-1)*.006,.005);
    const l=[.087,.096,.09,.069][j];
    finger.rotation.z=sign*(j-1.5)*(grip?.03:.115);
    finger.rotation.x=grip?-1.08:-.09-j*.055;
    const r=.0168-j*.0008;
    part(finger,[0,-l*.22,0],[r,l*.33,r]);
    const knuckle=joint(finger,"Knuckle"+side+j,0,-l*.45,0);
    knuckle.rotation.x=grip?-1.37:-.23;
    part(knuckle,[0,-l*.15,0],[r*.94,l*.255,r*.94]);
    part(knuckle,[0,-l*.419,l*.06],[r*.83,l*.197,r*.82],grip?-.74:-.3);
  }
  if(grip)rig.grip=joint(wrist,"Grip",0,-.082,.048);
}

function baseBody(M, skin, jacket, sash, spec) {
  function pivot(parent,name,x,y,z=0) {
    const g=new THREE.Group();
    g.name=name;
    g.position.set(x,y,z);parent?.add(g);return g;
  }
  const id=spec.id, index=SPECS.indexOf(spec);
  const wide=["bear","dragon","dino","shark"].includes(id);
  const dress=["lotus","deer","panda","bee","bunny","frost","sun","fox","cat"].includes(id);
  const coat=["penguin","owl","mouse","robot","astronaut"].includes(id);
  const tech=["robot","astronaut","shark","comet"].includes(id);
  const royal=["lotus","frost","sun","deer"].includes(id);
  const root=pivot(null,"Character",0,0);
  const torso=pivot(root,"Torso",0,0);
  const head=pivot(torso,"Head",0,1.795,-.092);
  head.scale.setScalar(wide?.577:.604);
  const rig={root,torso,head};
  const band=(p,m,y,w,d,h)=>ell(p,m,[0,y,0],[w,h,d],null,CYL(24));
  const w=wide?.305:dress?.234:.262;
  band(torso,skin,1.603,.091,.088,.235);
  loft(torso,jacket,[[.89,0,0,0,0],[.91,0,0,.228,.168],[1.123,0,0,w*.756,.138],[1.34,0,.007,w*.937,.177],[1.465,0,0,w,.151],[1.526,0,0,w*.84,.129],[1.579,0,0,.1,.101],[1.59,0,0,0,0]]);
  band(torso,M.accent,1.54,.141,.135,.104);
  band(torso,M.gold,1.58,.144,.139,.012);
  const hem=royal?.58:dress?.718-(index%3)*.031:coat?.795:.858;
  const skirt=royal?.411:dress?.364:coat?.337:.31;
  const folds=royal?.087:dress?.046:.018;
  loft(torso,M.body,[[hem-.014,0,0,.01,.01],[hem,0,0,skirt,.245],[hem+.055,0,0,skirt-.009,.238],[.956,0,0,.294,.209],[1.035,0,0,.22,.158],[1.084,0,0,.208,.139],[1.112,0,0,.01,.01]],folds);
  for(const [y,depth] of [[hem+.007,.248],[hem+.049,.242]]){
    const size=skirt-(y-hem)*.15+.004;
    loft(torso,M.gold,[[y,0,0,size,depth],[y+.012,0,0,size,depth]],folds);
  }
  band(torso,M.accent,1.058,.242,.19,.089);
  band(torso,M.gold,1.096,.243,.192,.011);
  ell(torso,M.gold,[0,1.055,.193],[.066,.069,.025]);
  add(torso,new THREE.OctahedronGeometry(),sash,[0,1.055,.217],[.045,.049,.022]);
  if(tech){
    // Luminous chest module and pale segmented flight suit.
    loft(torso,M.belly,[[1.18,0,.11,.061,.062],[1.32,0,.083,w*.79,.108],[1.45,0,.051,w*.91,.131],[1.502,0,.03,w*.64,.106]]);
    ell(torso,M.accent,[0,1.347,.191],[.079,.079,.023]);
    ell(torso,sash,[0,1.347,.212],[.055,.055,.009]);
    for(let i=-1;i<=1;i++)add(torso,BOX(),M.belly,[i*.024,1.346,.221],[.009,i?.031:.063,.006]);
  }else if(royal){
    for(let i=-3;i<=3;i++){
      const angle=i*.26;
      ell(torso,i%2?M.belly:M.body,[.16*Math.sin(angle),1.29+.16*Math.cos(angle),.177],[.036,.102,.016],[0,0,-angle*1.52]);
    }
    add(torso,new THREE.OctahedronGeometry(),sash,[0,1.295,.209],[.047,.102,.029]);
    for(let i=-3;i<=3;i++){
      const a=i*.393;
      add(torso,new THREE.OctahedronGeometry(),M.belly,[.406*Math.sin(a),hem+.112,.256*Math.cos(a)],[.023,.054,.014],[0,a,0]);
    }
  }else if(wide){
    for(let i=-1;i<=1;i++){
      loft(torso,i===0?M.body:M.accent,[[1.233+.098*i,0,.02,.232,.165],[1.28+.098*i,0,.011,.267,.185],[1.32+.098*i,0,.012,.243,.171]]);
      add(torso,new THREE.OctahedronGeometry(),M.gold,[0,1.281+.098*i,.201],[.058,.039,.016]);
    }
  }else for(const y of [1.182,1.27,1.355]){
    const z=.16+(y-1.18)*.14;
    ell(torso,M.gold,[0,y,z],[.059,.008,.008]);
    for(const sign of [-1,1])ell(torso,M.gold,[sign*.052,y,z],[.012,.014,.014]);
  }
  for (const s of [-1,1]) {
    const side=s<0?"L":"R";
    const leg=rig["leg"+side]=pivot(root,"Leg"+side,.132*s,.958);
    leg.rotation.z=s*.135;
    loft(leg,M.accent,[[-.49,0,0,0,0],[-.467,0,0,.078,.086],[-.4,0,0,.089,.094],[-.262,0,0,.102,.115],[-.11,0,0,.123,.126],[.04,0,0,.129,.134],[.095,0,0,0,0]],.018);
    const shin=pivot(leg,"Knee"+side,0,-.445);
    ell(shin,M.accent,[0,0,0],[.085,.089,.092]);
    loft(shin,jacket,[[-.408,0,0,.071,.077],[-.32,0,0,.071,.081],[-.184,0,-.009,.094,.107],[-.076,0,0,.099,.103],[-.043,0,0,.086,.09]],.02);
    band(shin,M.body,-.069,.107,.112,.062);
    band(shin,M.gold,-.089,.108,.113,.013);
    const foot=pivot(shin,"Ankle"+side,0,-.397);
    ell(foot,M.accent,[0,-.041,.047],[.099,.079,.163]);
    ell(foot,M.accent,[0,-.09,.048],[.104,.038,.171],null,CYL(20));
    ell(foot,M.gold,[0,-.065,.056],[.104,.013,.166],null,CYL(20));
    ell(foot,M.body,[0,-.029,.133],[.088,.055,.087]);
    if(tech||wide){
      for(let j=0;j<3;j++)band(shin,j===1?M.accent:tech?M.belly:M.body,-.186-.078*j,.097-j*.006,.116-j*.014,.072);
    }else if(royal){
      for(let j=0;j<3;j++)add(shin,new THREE.OctahedronGeometry(),j%2?sash:M.gold,[0,-.153-.072*j,.106-.009*j],[.026,.045,.009]);
    }else for(let j=0;j<3;j++)for(const dir of [-1,1])
      add(shin,BOX(),M.belly,[0,-.178-.06*j,.094-.006*j],[.12,.012,.011],[0,0,dir*.38]);
    const arm=rig["arm"+side]=pivot(torso,"Arm"+side,w*s,1.438);
    arm.rotation.z=.27*s;
    ell(arm,jacket,[0,-.14,0],[.087,.211,.091]);
    if(tech||wide){
      loft(arm,M.body,[[-.158,0,0,.105,.113],[-.079,.014*s,0,.145,.144],[.04,.021*s,0,.132,.132],[.089,0,0,.078,.069],[.105,0,0,0,0]],wide?.064:0);
      add(arm,new THREE.OctahedronGeometry(),wide?M.gold:M.belly,[s*.045,-.04,.137],[.051,.062,.015]);
    }else ell(arm,royal?M.belly:M.body,[0,-.042,0],[royal?.136:.111,.151,.121]);
    band(arm,M.accent,-.146,.099,.102,.06);
    band(arm,M.gold,-.17,.101,.105,.012);
    const elbow=pivot(arm,"Elbow"+side,0,-.30);
    elbow.rotation.x=-.34;
    ell(elbow,jacket,[0,-.086,0],[.073,.163,.077]);
    loft(elbow,M.accent,[[-.282,0,0,.062,.059],[-.24,0,0,.072,.072],[-.154,0,0,.08,.08],[-.139,0,0,.075,.079]]);
    for(const y of [-.26,-.166]) band(elbow,M.gold,y,y<-.2?.071:.082,y<-.2?.071:.082,.019);
    const wrist=pivot(elbow,"Wrist"+side,0,-.276);
    hands(wrist,side,skin,rig);
    // Tailored piping and contrasting shoulder panels.
    if(!tech&&!royal&&!wide)ell(torso,M.body,[s*w*.61,1.46,.124],[.06,.15,.04],[0,0,-s*.64]);
    ell(torso,M.gold,[s*.104,1.393,.169],[.021,.022,.016]);
    if(coat||dress){
      const len=coat?.51:.32;
      loft(torso,sash,[[1-len,s*.26,-.11,.005,.008],[1-len*.76,s*.218,-.18,.144,.05],[.835,s*.164,-.205,.143,.056],[1.035,s*.117,-.121,.119,.044]],.045);
    }
    if(dress&&!royal){
      const bow=pivot(torso,"Bow"+side,-.155,1.047,.157);
      ell(bow,sash,[s*.07,.013,0],[.084,.044,.033],[0,0,s*.42]);
      loft(bow,sash,[[-.26,.084*s,.104,0,0],[-.248,.091*s,.12,.047,.016],[-.118,.057*s,.079,.044,.016],[0,0,0,.032,.016]]);
    }
  }
  return rig;
}
// Each hero carries a personal instrument or tool, parented to the grip.
function signatureProp(rig,M,spec,iris,shine){
  const p=rig.grip;
  const {id}=spec;
  const brass=M.gold, wood=mat("Rosewood","#893e38"), trim=M.belly;
  const gem=(x,y,z,r,h=r,m=iris)=>add(p,new THREE.OctahedronGeometry(),m,[x,y,z],[r,h,r*.82]);
  const ring=(x,y,z,r,w,m=brass)=>add(p,new THREE.TorusGeometry(r,w,8,28),m,[x,y,z]);
  const ball=(x,y,z,w,h,d,m)=>ell(p,m,[x,y,z],[w,h,d],null,detailSphere);
  const rod=(x,y,z,r,h,m)=>add(p,CYL(12),m,[x,y,z],[r,h,r]);
  const stick=(x,y,xx,yy,z,r,m)=>add(p,CYL(8),m,[(x+xx)/2,(y+yy)/2,z],[r,Math.hypot(xx-x,yy-y),r],[0,0,Math.atan2(x-xx,yy-y)]);
  const star=(y,r,m)=>{
    const shape=new THREE.Shape();
    for(let i=0;i<=10;i++){
      const a=i*Math.PI/5,l=r*(i%2?.48:1);
      shape[i?"lineTo":"moveTo"](l*Math.sin(a),l*Math.cos(a));
    }
    return add(p,new THREE.ExtrudeGeometry(shape,{depth:.033,bevelSize:.008,bevelThickness:.007,bevelSegments:2}),m,[0,y,0]);
  };
  p.rotation.z=1.15;
  rod(0,.026,0,.021,.34,wood);
  for(const y of [-.134,-.087,.096,.177])rod(0,y,0,.027,.024,brass);
  gem(0,-.158,0,.024,.041);
  if(id==="fox"||id==="deer"){
    const fans=id==="fox";
    for(let j=-4;j<=4;j++){
      const a=j*.234,r=j%2?.353:.367;
      const x=Math.sin(a)*r, y=.1+Math.cos(a)*r;
      if(fans){
        const geo=new THREE.CircleGeometry(.351,6,Math.PI/2-a-.118,.238);
        add(p,geo,j%2?M.red:M.body,[0,.094,0]);
        stick(0,.096,x,y,.008,.008,brass);
        ball(x,y,.013,.014,.014,.014,trim);
      }else{
        const h=.202+.021*(j+4);
        rod(j*.035,.276,0,.017,h,j%2?wood:brass);
        ball(j*.035,.276+h/2,.001,.017,.008,.018,M.accent);
      }
    }
    if(!fans)for(const y of [.204,.27])stick(-.164,y,.164,y,.023,.014,M.body);
    gem(0,.13,.032,.044);
  }else if(["panda","penguin","dragon"].includes(id)){
    const lantern=id!=="panda";
    const lamp=lantern?(id==="dragon"?M.red:iris):trim;
    for(const y of [.173,.394])rod(0,y,0,.093,.034,brass);
    ball(0,.285,0,.125,.124,.125,lamp);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      const x=Math.sin(a),z=Math.cos(a);
      if(lantern)rod(.117*x,.285,.117*z,.006,.182,brass);
      else for(let j=0;j<4;j++)ball(.125*x,.231+j*.035,.125*z,.011,.011,.011,wood);
    }
    ring(0,.448,0,.056,.009);
    if(id==="dragon")gem(0,.486,0,.04,.106);
    if(id==="penguin")star(.286,.068,brass).position.z=.13;
  }else if(id==="robot"||id==="astronaut"||id==="owl"){
    if(id==="astronaut"){
      for(let j=0;j<3;j++){
        const x=(j-1)*.133, r=.06+.016*j;
        add(p,CYL(18),j%2?M.accent:brass,[x,.238,0],[r,.154,r],[0,0,Math.PI/2]);
      }
      ball(.23,.238,0,.027,.083,.083,iris);
    }else{
      ring(0,.321,0,.137,.021);
      ring(0,.321,0,.115,.009,M.accent);
      if(id==="robot"){
        for(let j=0;j<4;j++){
          const a=j*Math.PI/2;gem(Math.sin(a)*.138,.321+.138*Math.cos(a),.014,.028);
        }
        gem(0,.32,0,.067,.087);
      }else{
        const glass=mat("SeaGlass","#63c6f5",{transparent:true,opacity:.47});
        ball(0,.321,0,.114,.114,.025,glass);
        ball(-.044,.379,.024,.018,.032,.006,shine);
      }
    }
  }else if(id==="cat"||id==="lotus"){
    // Lyre with two curved arms, a bridge and seven strings.
    for(const s of [-1,1]){
      stick(0,.145,.124*s,.241,0,.023,brass);
      stick(.124*s,.241,.149*s,.433,0,.018,brass);
      ring(.139*s,.469,0,.035,.012);
    }
    stick(-.156,.414,.156,.414,0,.016,wood);
    for(let j=-3;j<=3;j++)rod(j*.028,.297,.009,.0035,.226,trim);
    ball(0,.203,.013,.126,.062,.033,id==="lotus"?M.body:wood);
    gem(0,.203,.057,.038,.047);
    if(id==="lotus")for(let j=-2;j<=2;j++)ell(p,j%2?M.body:trim,[j*.035,.455,.012],[.024,.054,.019],[0,0,-j*.39]);
  }else if(id==="bear"||id==="dino"){
    for(const s of [-1,1]){
      const x=s*.145;
      add(p,CYL(12),brass,[x,.274,0],[.11,.04,.11],[0,0,Math.PI/2]);
      add(p,CYL(12),M.accent,[x*1.19,.274,0],[.096,.032,.096],[0,0,Math.PI/2]);
    }
    add(p,CYL(12),id==="bear"?wood:M.body,[0,.274,0],[.103,.26,.103],[0,0,Math.PI/2]);
    gem(0,.274,.113,.055);
  }else if(id==="frog"||id==="bee"){
    const bee=id==="bee";
    for(let j=0;j<5;j++){
      if(bee)ball(0,.222+j*.04,0,.099-Math.abs(j-2)*.014,.031,.099,brass);
      else ell(p,j%2?trim:M.body,[.096*Math.sin(j*1.257),.329+.096*Math.cos(j*1.257),0],[.068,.087,.024],[0,0,-j*1.257]);
    }
    if(!bee)ball(0,.33,.025,.072,.072,.038,brass);
  }else if(id==="mouse"||id==="shark"){
    if(id==="mouse"){
      add(p,CYL(16),brass,[0,.205,0],[.035,.09,.035]);
      ball(0,.309,0,.085,.087,.085,M.accent);
      for(let j=-2;j<=2;j++)ring(0,.309+j*.023,0,.086-.005*j*j,.004,iris).rotation.x=Math.PI/2;
    }else{
      ring(0,.445,0,.052,.015);
      rod(0,.288,0,.021,.244,brass);
      stick(-.129,.355,.129,.355,0,.016,brass);
      for(const s of [-1,1]){stick(0,.151,.137*s,.233,0,.022,brass);gem(.137*s,.24,0,.037,.056)}
    }
  }else{
    const snow=id==="frost";
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      const r=snow?.165:.141;
      if(snow||id==="sun")gem(r*Math.sin(a),.321+r*Math.cos(a),0,.024,.066,snow?iris:brass).rotation.z=-a;
    }
    ring(0,.321,0,.119,.011);
    if(id==="sun")ball(0,.321,0,.097,.097,.063,M.body);
    else star(.321,.095,snow?trim:brass);
    gem(0,.321,.061,.042,.044,id==="bunny"?M.body:iris);
    if(id==="bunny")for(const s of [-1,1])ball(s*.04,.473,0,.028,.071,.017,M.body);
    if(id==="comet")for(let i=-1;i<=1;i++)stick(.075,.343+i*.036,.235-Math.abs(i)*.045,.38+i*.056,0,.012,M.red);
  }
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
  ["fox", "#ff9f43", "#282039", "#ffcfaa", "#3089a8"],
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

function sculptFace(head,skin,iris,ink,shine,blush,softFace=0) {
  // Painted gradients use mesh coordinates, so blush and shadows stay
  // registered to the cheeks as the jaw and head proportions vary.
  const feminine=softFace>0;
  const tone=mat("Lip",skin.color.clone().lerp(new THREE.Color(feminine?"#b82551":"#733642"),.56));
  const cheeks=new THREE.Color("#fe8367");
  const paintSkin=(geo)=>{
    const a=geo.getAttribute("position"),rgb=[];
    for(let j=0;j<a.count;j++){
      const x=Math.abs(a.getX(j)),y=a.getY(j),z=a.getZ(j);
      const cheek=Math.exp(-18*(x-.53)**2-58*(y+.357)**2)*Math.max(0,z);
      const warm=new THREE.Color(1,1,1).lerp(cheeks,cheek*.61);
      const socket=Math.exp(-25*(x-.38)**2-54*(y-.04)**2);
      warm.multiplyScalar(1-.18*socket-.25*Math.max(0,y)-.16*Math.max(0,-y-.55));
      rgb.push(...warm);
    }
    geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  };
  const jewel=SPH().clone(), hues=[];
  for(let j=0;j<jewel.attributes.position.count;j++){
    const y=jewel.attributes.position.getY(j);
    const f=.23+.89*(1-y)/2;
    hues.push(f,f,Math.min(1,f+.11));
  }
  jewel.setAttribute("color",new THREE.Float32BufferAttribute(hues,3));
  const irisStone=mat("Jewel",iris.color);
  const skinPaint=mat("Complexion",skin.color);
  const accent=mat("Lash",ink.color.clone().lerp(skin.color,.086));
  const lidShade=mat("Eyelid",skin.color.clone().multiplyScalar(.67));

  function group(parent,name){
    const g=new THREE.Group();g.name=name;parent.add(g);return g;
  }
  const shade=mat("NoseShadow",skin.color.clone().multiplyScalar(.53));
  const line=(g,m,points,width)=>add(g,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),10,width,5,false),m,[0,0,0]);
  const eyes=group(head,"Eyes");
  eyes.position.y=.106;
  const normal=group(head,"Mood_normal"),happy=group(head,"Mood_happy"),sad=group(head,"Mood_sad");
  const smile=group(normal,"Smile");
  // Reshape the lower half of the skull, leaving the eye sockets aligned.
  const shapes=[[.54,.48,-.31,0],[.557,.433,.06,0],[.516,.525,-.24,.17],[.492,.519,-.02,0],[.551,.465,.14,.32]];
  const eyeStyles=[[.14,.103,.1],[.133,.141,0],[.15,.081,.29],[.143,.078,-.17],[.122,.116,.32]];
  for(let i=0;i<5;i++){
    const face=group(head,"Face_"+i);
    const [w,h,taper,square]=shapes[i];
    const geo=new THREE.SphereGeometry(1,36,28),pos=geo.attributes.position;
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
      const lower=Math.max(0,-y-.23)/.77;
      const jaw=feminine?-.1:.015;
      const roundedJaw=taper*(1-softFace*.60)+jaw;
      const cheek=Math.exp(-16*(Math.abs(x)-.51)**2-44*(y+.31)**2);
      pos.setXYZ(j,x*(1+roundedJaw*lower**1.6+square*(1-softFace*.85)*lower**3+softFace*.07*cheek),y*(1+square*.17*(1-lower)*lower*(1-softFace*.85)),z*(1+.047*cheek+.075*lower));
    }
    geo.computeVertexNormals();
    const normals=geo.attributes.normal;
    for(let n=0;n<normals.count;n++)if(!normals.getX(n)&&!normals.getY(n)&&!normals.getZ(n))normals.setXYZ(n,0,Math.sign(pos.getY(n)),0);
    paintSkin(geo);ell(face,skinPaint,[0,.15,.29],[w,h,.395],null,geo);
    const eye=group(eyes,"Eye_"+i),pupil=group(eyes,"Iris_"+i),brow=group(head,"Brow_"+i);
    const [rx,ry,tilt]=eyeStyles[i];
    for(const s of [-1,1]){
      const rim=group(eye,'Lid'+i+(s<0?'L':'R'));
      rim.position.set(.207*s,0,.661);
      rim.rotation.set(0,s*.34,s*tilt*(1-softFace*.38));
      ell(rim,ink,[0,.006,0],[rx+.012,ry+.014,.031]);
      ell(rim,shine,[0,-.006,.012],[rx,ry,.03]);
      line(rim,accent,[[-s*rx,.002,.014],[-s*rx*.62,ry*.79,.028],[0,ry,.035],[s*rx*.68,ry*.795,.024],[s*rx*1.03,ry*.23,.009]],feminine?.015:.011);
      line(rim,lidShade,[[-s*rx*.74,ry*.94,-.002],[0,ry+.041,.005],[s*rx*.88,ry*.81,-.006]],.005);
      if(feminine)for(let k=0;k<3;k++){
        const y=ry*(.36+.18*k),x=s*rx*(.95-.096*k);
        line(rim,ink,[[x,y,.015],[x+s*.029,y+.014,.02],[x+s*(.061-k*.009),y+.043,.009]],.008-k*.001);
      }
      const globe=group(pupil,'IrisCore'+i+(s<0?'L':'R'));
      globe.position.set(s*.201,0,.697);
      globe.rotation.y=s*.31;
      const width=[.076,.094,.067,.087,.054][i];
      ell(globe,ink,[0,0,0],[width+.008,.104,.019]);
      ell(globe,irisStone,[0,-.009,.01],[width,.087,.019],null,jewel);
      const gleam=mat("IrisLight",iris.color.clone().lerp(new THREE.Color("#fff4d9"),.53));
      for(let k=-2;k<=2;k++)ell(globe,gleam,[k*width*.276,-.068+.005*k*k,.027],[.004,.013,.003],[0,0,k*.31],detailSphere);
      ell(globe,ink,[0,.014,.024],[i===2?.014:width*.61,.064,.014]);
      if(i===3){
        for(const angle of [0,Math.PI/2])ell(globe,shine,[0,.005,.046],[.014,.061,.009],[0,0,angle]);
      }else ell(globe,shine,[-.023,.04,.042],[.024,.029,.01]);
      ell(globe,shine,[.026,-.047,.037],[.011,.013,.008]);
      const [inside,mid,outside]=[[.26,.294,.273],[.254,.326,.291],[.223,.285,.317],[.314,.291,.244],[.267,.267,.268]][i];
      const smooth=(t,target)=>t*(1-softFace*.83)+target*softFace*.83;
      line(brow,ink,[[s*.095,smooth(inside,.270),.709],[s*.21,smooth(mid,.306),.699],[s*.335,smooth(outside,.264),.627]],(i===2?.023:.014)*(1-softFace*.47));
    }
    const mouth=group(smile,"Mouth_"+i);
    mouth.position.z=.021;
    if(feminine)ell(mouth,tone,[0,i===4?-.096:-.131,.635],[i===3?.04:.064,.015,.012]);
    if(i===1||i===3){
      ell(mouth,ink,[0,-.103,.635],[i===1?.116:.047,i===1?.066:.056,.021]);
      ell(mouth,blush,[0,-.123,.651],[i===1?.075:.028,.026,.011]);
      if(i===1)ell(mouth,shine,[0,-.077,.654],[.083,.019,.009]);
    }else{
      line(mouth,ink,[[-.092,-.087,.632],[0,i===4?-.084-softFace*.018:-.119,.639],[.092,i===2?-.049:-.087,.632]],.012*(1-softFace*.20));
    }
  }
  for(let i=0;i<4;i++){
    const nose=group(head,"Nose_"+i);
    const width=[.032,.025,.037,.039][i]*(1-softFace*.15),tip=[.72,.744,.714,.735][i];
    loft(nose,skin,[[ -.029,0,.672,.006,.01],[-.017,0,.686,width,.021],[.004,0,.68,width,tip-.68],[.036,0,.663,width*.7,.039],[i===3?.182:.113,0,.656,.018,.024]]);
    for(const s of [-1,1])ell(nose,shade,[s*.018,-.015,.702],[.008,.004,.005],null,detailSphere);

    if(i===2) for(const s of [-1,1]) for(let j=0;j<3;j++)
      ell(nose,shade,[s*(.227+j*.039),-.036+.018*(j%2),.649-j*.018],[.011,.011,.011]);
  }
  const voice=group(head,"Voice");
  voice.position.set(0,-.108,.666);
  ell(voice,ink,[0,0,0],[.081,.061,.026]);
  ell(voice,blush,[0,-.028,.019],[.052,.023,.009]);
  ell(voice,shine,[0,.03,.018],[.062,.013,.008]);
  happy.position.z=.023;
  sad.position.z=.016;
  ell(happy,ink,[0,-.102,.63],[.117,.078,.027]);
  ell(happy,blush,[0,-.132,.65],[.076,.039,.015]);
  line(sad,ink,[[-.082,-.131,.612],[0,-.088,.646],[.082,-.131,.612]],.014);
  for(const s of [-1,1])ell(sad,iris,[s*.25,-.035,.657],[.031,.067,.018]);
}

function buildHero(M, spec) {
  const {id} = spec;
  const hair = mat("Hair", spec.hair);
  const skin = mat("Skin", spec.skin);
  const jacket=mat("Jacket",id==="fox"?"#bc1e33":spec.hair);
  const sash=mat("Sash",id==="fox"?"#607d23":spec.iris);
  const rig = baseBody(M,skin,jacket,sash,spec);
  const {head} = rig;
  const torso = new THREE.Group();
  torso.scale.set(.73,.83,.67);
  torso.position.y=.65;
  rig.torso.add(torso);
  const ink = mat("Ink", "#190f2b");
  const shine = new THREE.MeshBasicMaterial({name:"Sparkle", color:0xffffff});
  const iris = mat("Iris", spec.iris);
  const blush = mat("Blush", "#fa777b");
  const ball = (m,x,y,z,a,b,c,tilt=0) => ell(head,m,[x,y,z],[a,b,c],[0,0,tilt]);
  // Hair cap and inset face.
  ball(hair,0,.25,-.06,.623,.564,.58);
  ball(hair,0,.22,.13,.59,.53,.51);
  const feminine=["fox","panda","cat","astronaut","bunny","bee","deer","lotus","frost","sun"].includes(id);
  sculptFace(head,skin,iris,ink,shine,blush,feminine?.46:0);
  signatureProp(rig,M,spec,iris,shine);
  for (const s of [-1,1]) {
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
    ball(skin,s*.507,.079,.22,.093,.111,.079);
    ball(M.gold,s*.54,-.017,.263,.034,.062,.034);
  }
  if(id==="dino") for(const x of [-.32,0,.32])
    add(head,CONE(8),M.gold,[x,.87-x*x,0],[.14,.256,.14],[0,0,-x]);
  if(id==="penguin") ball(M.gold,0,.723,.342,.177,.065,.115);
  if(id==="astronaut") add(head,new THREE.TorusGeometry(.56,.067,10,48),M.belly,[0,.237,.335]);
  // Layer the fringe differently for each silhouette.
  const parting=SPECS.indexOf(spec)%5;
  const strand=mat("Strand",hair.color.clone().lerp(new THREE.Color(spec.iris),.22));
  for(let i=-3;i<=3;i++){
    const x=i*.127,z=.681-x*x*.96;
    const tip=.372+.04*Math.cos(2.8*i+parting)+.012*(i%2)+.034*Math.cos(i+parting);
    const sweep=[.058,-.072,.034,-.042,.096][parting];
    loft(head,strand,[[tip+.054,x+sweep*.57,z+.041,0,0],[.497,x-.013,z+.033,.029,.012],[.61,x*.887,z-.041,.022,.009],[.73,x*.68,z-.225,0,0]]);
    loft(head,hair,[[tip,x+sweep,z,.001,.001],[tip+.05,x+.019,z,.068,.035],[.478,x-.018,z-.038,.104,.068],[.65,x*.84,z-.19,.118,.099],[.766,x*.58,z-.393,.074,.062],[.78,x*.58,z-.41,0,0]]);
  }
  const group=(parent,name)=>{
    const node=new THREE.Group();
    node.name=name;
    parent.add(node);
    return node;
  };
  const buns=group(head,"Hair_buns"), tails=group(head,"Hair_tails"), spikes=group(head,"Hair_spikes");
  const mint=mat("Aurora","#36efd1"), violet=mat("Velvet","#8b44fa"), flame=mat("Flame","#ff602c");
  const reward=(sku,parent=rig.torso)=>group(parent,"Reward_"+sku);
  const spark=reward("spark"), wings=reward("wings"), nova=reward("nova");
  const comet=reward("comet",head), mantle=reward("mantle"), orbit=reward("orbit",head);
  const gem=(parent,m,x,y,z,r)=>add(parent,new THREE.OctahedronGeometry(1),m,[x,y,z],[r,1.55*r,r]);
  for(const s of [-1,1]){
    gem(spark,M.gold,s*.65,1.51,.1,.066);
    gem(spark,shine,s*.73,1.41,.1,.034);
    for(let j=0;j<3;j++){
      ell(wings,j===1?shine:mint,[s*(.55-j*.04),1.36-.118*j,-.24],[.09,.36-j*.045,.056],[0,0,-s*(.86+.26*j)]);
      gem(nova,M.gold,s*(.83-.04*j),1.65-.18*j,-.23,.056);
      gem(orbit,j===0?M.gold:mint,s*(.25+.2*j),1.11-.095*j,.32,.079-.012*j);
    }
    ell(comet,mint,[s*.595,.20,.43],[.114,.42,.13],[0,0,s*.27]);
    ell(comet,violet,[s*.69,.10,.38],[.094,.35,.095],[0,0,s*.33]);
    gem(comet,M.gold,s*.56,.43,.56,.074);
    ell(mantle,violet,[s*.28,.97,-.18],[.24,.53,.13],[0,0,s*.38]);
    ell(mantle,violet,[s*.29,1.38,.12],[.19,.12,.17]);
    ell(mantle,M.gold,[s*.24,1.36,.26],[.07,.07,.045]);
  }
  gem(mantle,mint,0,1.29,.34,.086);
  for(const pet of ["puff","ember"]){
    const buddy=reward(pet), cat=pet==="puff", coat=cat?mint:flame;
    ell(buddy,coat,[.63,.82,.35],[.178,.165,.15]);
    ell(buddy,M.belly,[.63,.765,.47],[.11,.072,.035]);
    for(const s of [-1,1]){
      gem(buddy,cat?coat:M.gold,.63+s*.093,.957,.35,cat?.066:.049);
      ell(buddy,ink,[.63+s*.067,.84,.487],[.024,.035,.016]);
      ell(buddy,shine,[.625+s*.067,.851,.5],[.009,.009,.006]);
      ell(buddy,cat?shine:M.gold,[.63+s*.17,.8,.36],[.05,.094,.054],[0,0,-s*.81]);
    }
    gem(buddy,cat?blush:M.gold,.63,.789,.506,.023);
    if(!cat)gem(buddy,flame,.63,.99,.35,.076);
  }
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
    ell(buns,hair,[s*.53,.48,.33],[.213,.211,.185]);
    const lock=group(tails,s<0?"RibbonL":"RibbonR");
    lock.position.set(s*.54,.486,-.056);
    for(const i of [0,1]){
      const f=i?.77:1;
      loft(lock,hair,[
        [-1.29*f,s*.76,-.29,0,0],[-1.21*f,s*.815,-.33,.055,.058],
        [-1.106*f,s*.705,-.42,.126,.077],[-1.035*f,s*.46,-.44,.146,.08],
        [-.9*f,s*.307,-.381,.123,.091],[-.66*f,s*.258,-.316,.119,.116],
        [-.39*f,s*(.35+.12*i),-.25,.122,.106],[-.137,s*(.362+.124*i),-.13,.131,.112],
        [.043,s*.24,-.068,.146,.128],[.109,0,0,.083,.078],[.119,0,0,0,0]
      ]);
    }
    ell(lock,jacket,[0,.024,.025],[.099,.149,.147],[0,0,s*.37]);
    ell(lock,M.gold,[s*.034,.038,.155],[.063,.071,.052]);
    loft(head,hair,[[-.289,s*.499,.443,0,0],[-.026,s*.45,.509,.066,.052],[.267,s*.47,.482,.078,.092],[.515,s*.375,.382,.088,.069],[.63,s*.36,.31,0,0]]);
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
  addItems(head,M,{topY:.846,glassesY:.12,glassesZ:.778});
  head.getObjectByName("Item_glasses").scale.set(1.36,1.38,1);
  head.getObjectByName("Item_glasses").position.y=-.046;
  // Accents on each wardrobe layer share the same dye as the trousers.
  for (const s of [-1,1]){
    ell(armor,M.accent,[s*.205,.815,.301],[.113,.221,.047],[0,0,-s*.31]);
    ell(armor,M.gold,[s*.172,.797,.348],[.018,.179,.015],[0,0,-s*.34]);
    for(let j=0;j<3;j++)ell(armor,M.gold,[s*(.11+.052*j),.61+j*.017,.348-.017*j],[.023,.023,.02],null,detailSphere);
    ell(suit,M.belly,[s*.129,.906,.362],[.061,.165,.022],[0,0,-s*.59]);
    ell(suit,M.body,[s*.213,.851,.32],[.055,.184,.027],[0,0,-s*.36]);
    ell(scarf,M.body,[s*.19,1.053,.301],[.231,.055,.066],[0,0,s*.215]);
    ell(phones,M.gold,[s*.752,.195,.34],[.096,.104,.056]);
    ell(phones,ink,[s*.758,.195,.372],[.065,.073,.036]);
    for(let k=-1;k<=1;k++)
      ell(phones,shine,[s*.758+k*.031,.195,.407],[.007,k?.026:.047,.007],null,detailSphere);
    const g=head.getObjectByName("Item_glasses");
    const lens=mat("Lens","#85cdea",{transparent:true,opacity:.22});
    ell(g,lens,[s*.16,.12,.777],[.105,.103,.012]);
    ell(g,shine,[s*.16-.053,.163,.791],[.009,.036,.004],[0,0,-.51]);
    const crown=head.getObjectByName("Item_crown");
    for(let k=1;k<=2;k++)gem(crown,iris,s*k*.095,.925,.235-.022*k*k,.021);
    const hat=head.getObjectByName("Item_hat");
    ell(hat,M.gold,[0,.901,.27],[.062,.057,.016]);
    ell(hat,iris,[0,.901,.283],[.039,.037,.011]);
    for(let k=0;k<5;k++)gem(head.getObjectByName("Item_halo"),shine,s*.394*Math.cos(k*.63),1.027+.057*Math.sin(k*.63),.39*Math.sin(k*.63),.019);
  }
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

// Bake normalized cubic curves. glTF plays the dense keys with the same
// timing in the shared atlas renderer and the interactive portrait.
function soften(track,loop){
 const t=track.times, v=track.values, stride=track.getValueSize(), n=t.length;
 const quat=stride===4, times=[], values=[];
 const keys=Array.from({length:n},(_,i)=>Array.from(v.slice(i*stride,(i+1)*stride)));
 if(quat)for(let i=1;i<n;i++){
   if(keys[i].reduce((a,b,k)=>a+b*keys[i-1][k],0)<0)keys[i]=keys[i].map(x=>-x);
 }
 const slope=(i,k)=>{
   if(!loop&&(i===0||i===n-1))return 0;
   const a=i===0?n-2:i-1,b=i===n-1?1:i+1;
   const l=(keys[i][k]-keys[a][k])/((i===0?t[n-1]:t[i])-t[a]);
   const r=(keys[b][k]-keys[i][k])/(t[b]-(i===n-1?0:t[i]));
   return l*r>0?2*l*r/(l+r):0;
 };
 for(let i=0;i<n-1;i++){
   const dt=t[i+1]-t[i], steps=Math.max(1,Math.ceil(dt*24));
   for(let j=0;j<steps;j++){
     const u=j/steps, w=u*u*(3-2*u);
     const row=keys[i].map((x,k)=>x*(1-w)+keys[i+1][k]*w+
       dt*u*(1-u)*((1-u)*slope(i,k)-u*slope(i+1,k)));
     times.push(t[i]+dt*u);
     const mag=quat?Math.hypot(...row):1;
     values.push(...row.map(x=>x/mag));
   }
 }
 times.push(t[n-1]);values.push(...keys[n-1]);
 return new track.constructor(track.name,times,values);
}

function secondaryMotion(clip){
 const times=Array.from({length:17},(_,i)=>i*clip.duration/16);
 const run=clip.name==="Run",wave=clip.name==="Wave",idle=clip.name==="Idle";
 for(const s of [-1,1]){
   const side=s===1?"R":"L";
   const curve=(part,fn)=>clip.tracks.push(qTrack(part+side,times,times.map(t=>fn(t/clip.duration*Math.PI*2,t))));
   const bounce=(p)=>.5-.5*Math.cos(2*p);
   curve("Elbow",p=>{
     const reach=run?1.15+.25*s*Math.cos(p-.32):
       wave&&s===1?.25+.77*Math.sin(p/2):
       idle?(s<0?.83:.29)+.075*Math.sin(p-.5):
       clip.name==="Backflip"?.4+.93*Math.sin(p/2):
       .41+.25*bounce(p-.41);
     return [-reach,0,0];
   });
   curve("Wrist",p=>[s<0?(run?.46:idle?.78:.53):.12,s*.14,
     wave&&s===1?.56*Math.sin(3*p)*Math.sin(p/2):.064*Math.cos(p+.34)]);
   curve("Knee",p=>{
     let bend=.065;
     if(run)bend=.17+1.18*Math.max(0,s*Math.cos(p-.76));
     if(clip.name==="Dance")bend+=.67*Math.max(0,s*Math.sin(p*2-.3));
     if(clip.name==="Backflip")bend+=1.12*Math.sin(p/2)**2;
     if(["Top move","Win","Cheer"].includes(clip.name))bend+=.54*bounce(p-.37);
     if(clip.name==="Bow")bend+=.18*Math.sin(p/2);
     return [bend,0,0];
   });
   curve("Ankle",p=>[run?.17+.48*s*Math.cos(p-.8):idle?-.065:.13*bounce(p),0,0]);
 }
 clip.tracks=clip.tracks.map(track=>soften(track,["Idle","Run","Win","Dance"].includes(clip.name)));
}

function buildClips() {
  // Idle: 2.4 s loop, soft breathing and arm sway.
  const it = [0, 0.6, 1.2, 1.8, 2.4];
  const idle = new THREE.AnimationClip("Idle", 2.4, [
    yTrack("Torso", it, [0, 0.017, 0.023, 0.012, 0]),
    qTrack("ArmL", it, [-.43,-.37,-.33,-.39,-.43].map(z=>[-.12,0,z])),
    qTrack("ArmR", it, [.31,.385,.34,.29,.31].map(z=>[-.077,0,z])),
    qTrack("Torso", it, [-.02,.003,-.016,-.042,-.02].map(z=>[0,-.095,z])),
    qTrack("Head", it, [[0,.1,.12],[.03,.19,.16],[.03,.11,.1],[.03,.03,.08],[0,.1,.12]]),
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
    qTrack("ArmR", [0,.2,.4,.6,.8,1,1.2], [.28,2.18,1.95,2.17,1.94,2.14,.28].map(z=>[0,0,z])),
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
  // Alternating foot strikes with the opposite arm forward and a short flight phase.
  const stride = Array.from({length:9},(_,i)=>i*.065);
  const run = new THREE.AnimationClip("Run",.52,[
    yTrack("Character",stride,[0,.065,.12,.05,0,.065,.12,.05,0]),
    qTrack("Torso",stride,stride.map((_,i)=>[.23,.14*Math.cos(i*Math.PI/4),0])),
    qTrack("Head",stride,stride.map((_,i)=>[-.12,-.26,.045*Math.cos(i*Math.PI/4)])),
    ...[-1,1].flatMap(side=>{
      const suffix=side<0?"L":"R";
      return [
        qTrack("Leg"+suffix,stride,stride.map((_,i)=>[side*.89*Math.cos(i*Math.PI/4),0,side*.12])),
        qTrack("Arm"+suffix,stride,stride.map((_,i)=>[-.32-side*1.07*Math.cos(i*Math.PI/4),0,side*.38]))
      ];
    })
  ]);
  const clips=[run, idle, cheer, topMove, win, wave, bow, dance, flip, sad];
  for (const clip of clips) {
    for(const pet of ["Reward_puff","Reward_ember"])clip.tracks.push(yTrack(pet,[0,clip.duration/2,clip.duration],[0,.08,0]));
    const sway=clip===idle?.09:.26;
    for (const side of ["RibbonL","RibbonR"]) {
      const times=Array.from({length:9},(_,i)=>clip.duration*i/8);
      clip.tracks.push(qTrack(side,times,times.map((_,i)=>[
        sway*Math.sin(i*Math.PI/4),0,sway*Math.sin(i*Math.PI/2)*(side==="RibbonL"?-1:1)
      ])));
    }
  }
  for(const clip of clips)secondaryMotion(clip);
  return clips;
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

  for (const spec of [...SPECS, ...SCRIPTURE_HEROES,...SCRIPTURE_MASTERY_HEROES]) {
    const M = materialsFor(spec);
    const scripture = "hairStyle" in spec;
    const r = scripture ? buildScriptureHero(spec, { mat, ell, add, loft, sculptFace, BOX, CYL, CONE }) : buildHero(M, spec);
    addShopRewards(r, spec, scripture);
    // Put the feet on the ground plane.
    r.root.position.y = -0.03;

    const glb = await exporter.parseAsync(r.root, { binary: true, animations: scripture ? scriptureClips(clips,spec) : clips, onlyVisible: true });
    const file = path.join(OUT_DIR, `${spec.id}.glb`);
    fs.writeFileSync(file, Buffer.from(glb));
    console.log(`${spec.id}.glb: ${(glb.byteLength / 1024).toFixed(1)} KB`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
