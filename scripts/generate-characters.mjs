// Generate the shared hero rigs, wardrobe meshes and animations in public/characters/.
// Run: node scripts/generate-characters.mjs
import * as THREE from "three";
import { buildScriptureHero, scriptureClips } from "./scripture-hero-rigs.mjs";
import { SCRIPTURE_HEROES } from "../src/lib/scriptureHeroes.ts";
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
  const vertices = [], index = [], n = 24;
  rings.forEach(([y,x,z,w,d],i) => {
    for (let j=0;j<n;j++) {
      const angle=j*2*Math.PI/n, r=1+folds*Math.cos(8*angle+i*.24);
      vertices.push(x+w*r*Math.sin(angle),y,z+d*r*Math.cos(angle));
      const a=i*n+j,b=i*n+(j+1)%n;
      if(i)index.push(a-n,b-n,a,a,b-n,b);
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return add(parent,geo,material,[0,0,0]);
}

function baseBody(M, skin, jacket, sash) {
  function pivot(parent,name,x,y,z=0) {
    const g=new THREE.Group();
    g.name=name;
    g.position.set(x,y,z);
    parent?.add(g);
    return g;
  }
  const root=pivot(null,"Character",0,0);
  const torso=pivot(root,"Torso",0,0);
  const head=pivot(torso,"Head",0,1.745,-.085);
  head.scale.setScalar(.68);
  const rig={root,torso,head};
  const band=(p,m,y,w,d,h)=>ell(p,m,[0,y,0],[w,h,d],null,CYL(24));
  band(torso,skin,1.56,.106,.106,.25);
  loft(torso,jacket,[[.84,0,0,0,0],[.89,0,0,.24,.18],[1.12,0,0,.193,.144],[1.38,0,0,.265,.18],[1.48,0,0,.26,.15],[1.54,0,0,.105,.12],[1.55,0,0,0,0]]);
  band(torso,M.accent,1.51,.152,.152,.1);
  band(torso,M.gold,1.528,.155,.155,.015);
  for(const y of [1.22,1.31,1.4]) {
    ell(torso,M.gold,[0,y,.184],[.048,.011,.01]);
    ell(torso,M.gold,[.043,y,.184],[.016,.016,.016]);
  }
  loft(torso,sash,[[.78,0,0,0,0],[.805,0,0,.39,.264],[.84,0,0,.394,.265],[.99,0,0,.245,.19],[1.12,0,0,.224,.17],[1.13,0,0,0,0]],.075);
  band(torso,M.accent,1.04,.246,.2,.067);
  band(torso,M.gold,1.052,.249,.204,.014);
  for (const s of [-1,1]) {
    const side=s<0?"L":"R";
    const leg=rig["leg"+side]=pivot(root,"Leg"+side,.155*s,.91);
    leg.rotation.z=s*.207;
    loft(leg,M.body,[[-.565,0,0,0,0],[-.54,0,0,.112,.124],[-.455,.019*s,0,.182,.187],[-.31,.03*s,0,.207,.217],[-.13,.015*s,0,.16,.155],[.032,0,0,.13,.123],[.09,0,0,0,0]],.09);
    loft(leg,M.accent,[[-.908,0,.066,0,0],[-.903,0,.066,.106,.18],[-.838,0,.07,.108,.18],[-.767,0,.02,.09,.12],[-.54,0,0,.118,.12],[-.52,0,0,0,0]]);
    band(leg,M.accent,-.535,.135,.139,.074);
    band(leg,M.gold,-.558,.137,.14,.017);
    for(const y of [-.646,-.725]) for(const dir of [-1,1])
      add(leg,BOX(),jacket,[0,y,.121],[.134,.018,.014],[0,0,dir*.47]);
    const arm=rig["arm"+side]=pivot(torso,"Arm"+side,.255*s,1.415);
    arm.rotation.z=.31*s;
    ell(arm,skin,[0,-.213,0],[.073,.267,.075]);
    ell(arm,skin,[0,-.434,.043],[.069,.177,.071],[-.32,0,0]);
    ell(arm,jacket,[0,-.04,0],[.114,.144,.121]);
    band(arm,M.accent,-.14,.098,.097,.066);
    band(arm,M.gold,-.168,.1,.1,.016);
    ell(arm,M.accent,[0,-.508,.071],[.08,.102,.079],[-.32,0,0]);
    ell(arm,M.gold,[0,-.55,.087],[.082,.026,.082],[-.32,0,0]);
    ell(arm,skin,[0,-.633,.117],[.071,.098,.072]);
    ell(arm,skin,[-s*.055,-.61,.16],[.036,.055,.036],[0,0,.43*s]);
    const bow=pivot(torso,"Bow"+side,-.091,1.03,.219);
    ell(bow,M.belly,[s*.088,.026,0],[.098,.055,.046],[0,0,s*.31]);
    loft(bow,M.belly,[[-.319,.131*s,.115,0,0],[-.284,.107*s,.114,.063,.016],[-.145,.07*s,.072,.044,.016],[0,0,0,.036,.016]]);
  }
  ell(torso,M.gold,[-.09,1.03,.254],[.05,.054,.042]);
  return rig;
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
      const cheek=softFace*.075*Math.max(0,1-Math.abs(y+.20)/.48);
      const roundedJaw=taper*(1-softFace*.63)-.035*softFace;
      pos.setXYZ(j,x*(1+roundedJaw*lower**1.6+square*(1-softFace*.85)*lower**3+cheek),y*(1+square*.17*(1-lower)*lower*(1-softFace*.85)),z);
    }
    geo.computeVertexNormals();
    const normals=geo.attributes.normal;
    for(let n=0;n<normals.count;n++)if(!normals.getX(n)&&!normals.getY(n)&&!normals.getZ(n))normals.setXYZ(n,0,Math.sign(pos.getY(n)),0);
    ell(face,skin,[0,.15,.29],[w*(1-softFace*.035),h*(1-softFace*.02),.395],null,geo);
    const eye=group(eyes,"Eye_"+i),pupil=group(eyes,"Iris_"+i),brow=group(head,"Brow_"+i);
    const [rx,ry,tilt]=eyeStyles[i];
    for(const s of [-1,1]){
      const rim=group(eye,'Lid'+i+(s<0?'L':'R'));
      rim.position.set(.207*s,0,.661);
      rim.rotation.set(0,s*.34,s*tilt*(1-softFace*.38));
      ell(rim,ink,[0,.006,0],[rx+.012,ry+.014,.031]);
      ell(rim,shine,[0,-.006,.012],[rx,ry,.03]);
      if(i!==3)ell(rim,ink,[s*rx*.87,ry*.59,0],[.067,.014,.016],[0,0,s*.5]);
      const globe=group(pupil,'IrisCore'+i+(s<0?'L':'R'));
      globe.position.set(s*.201,0,.697);
      globe.rotation.y=s*.31;
      const width=[.076,.094,.067,.087,.054][i];
      ell(globe,ink,[0,0,0],[width+.008,.104,.019]);
      ell(globe,iris,[0,-.009,.01],[width,.087,.019]);
      ell(globe,ink,[0,.014,.024],[i===2?.014:width*.61,.064,.014]);
      if(i===3){
        for(const angle of [0,Math.PI/2])ell(globe,shine,[0,.005,.046],[.014,.061,.009],[0,0,angle]);
      }else ell(globe,shine,[-.023,.04,.042],[.024,.029,.01]);
      ell(globe,shine,[.026,-.047,.037],[.011,.013,.008]);
      const [inside,mid,outside]=[[.26,.294,.273],[.254,.326,.291],[.223,.285,.317],[.314,.291,.244],[.267,.267,.268]][i];
      const smooth=(t,target)=>t*(1-softFace*.83)+target*softFace*.83;
      line(brow,ink,[[s*.095,smooth(inside,.270),.709],[s*.21,smooth(mid,.306),.699],[s*.335,smooth(outside,.264),.627]],(i===2?.023:.014)*(1-softFace*.47));
      ell(face,blush,[s*.319,-.025,.581],[.059,.019,.014],[0,s*.53,0]);
    }
    const mouth=group(smile,"Mouth_"+i);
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
    ell(nose,skin,[0,.002,.666],[(i===1?.022:.036)*(1-softFace*.15),(i===3?.078:.034)*(1-softFace*.15),i===1?.068:.04]);
    ell(nose,shade,[.006,-.016,.699],[i===3?.027:.016,.009,.009],[0,0,i===1?.52:0]);
    if(i===2) for(const s of [-1,1]) for(let j=0;j<3;j++)
      ell(nose,shade,[s*(.227+j*.039),-.036+.018*(j%2),.649-j*.018],[.011,.011,.011]);
  }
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
  const rig = baseBody(M,skin,jacket,sash);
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
  sculptFace(head,skin,iris,ink,shine,blush);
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
  // Tapered, overlapping fringe.
  for(let i=-3;i<=3;i++){
    const x=i*.127,z=.681-x*x*.96;
    const tip=.343+.04*Math.cos(2.8*i)+.024*(i%2);
    loft(head,hair,[[tip,x+.062,z,.001,.001],[tip+.05,x+.019,z,.068,.035],[.478,x-.018,z-.038,.104,.068],[.65,x*.84,z-.19,.118,.099],[.766,x*.58,z-.393,.074,.062],[.78,x*.58,z-.41,0,0]]);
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
    qTrack("ArmL", it, [-.64,-.52,-.58,-.47,-.64].map(z=>[-.31,0,z])),
    qTrack("ArmR", it, [.47,.66,.56,.69,.47].map(z=>[-.18,0,z])),
    qTrack("Torso", it, [-.06,-.035,-.06,-.085,-.06].map(z=>[0,-.22,z])),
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

  for (const spec of [...SPECS, ...SCRIPTURE_HEROES]) {
    const M = materialsFor(spec);
    const scripture = "hairStyle" in spec;
    const r = scripture ? buildScriptureHero(spec, { mat, ell, add, loft, sculptFace, BOX, CYL, CONE }) : buildHero(M, spec);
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

