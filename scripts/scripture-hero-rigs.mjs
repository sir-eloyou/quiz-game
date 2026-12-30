// New original low-poly educational models, separate from the existing fantasy rigs.
import * as T from "three";
import { applyRestPose, gripPoint, RIGHT_GRIP, riggedScriptureClips } from "./scripture-motion-rig.mjs";

export function buildScriptureHero(s, H) {
  const identity=s.baseId??s.id;
  const {mat,ell,add,loft,sculptFace,BOX,CYL,CONE}=H;
  const group=(p,name,x=0,y=0,z=0)=>{const g=new T.Group();g.name=name;g.position.set(x,y,z);p?.add(g);return g;};
  const root=group(null,"Character"), torso=group(root,"Torso"), head=group(torso,"Head",0,1.745,-.085);
  head.scale.setScalar(.68);
  const skin=mat("Skin",s.skin),hair=mat("Hair",s.hair),cloth=mat("ScriptureFabric",s.cloth,{side:T.DoubleSide}),
    trim=mat("ScriptureTrim",s.trim,{side:T.DoubleSide}),linen=mat("Linen","#d7c6a2",{side:T.DoubleSide}),
    leather=mat("Leather","#5d4632"),wood=mat("Wood","#88613c"),metal=mat("Brass","#bc944d",{metalness:.25});
  const ink=mat("Ink","#32241e"),shine=new T.MeshBasicMaterial({name:"Sparkle",color:0xffffff}),iris=mat("Iris",s.iris),blush=mat("Blush","#af6954");
  const sphere=(p,m,x,y,z,a,b,c,tilt=0)=>ell(p,m,[x,y,z],[a,b,c],[0,0,tilt]);
  const band=(p,m,y,w,d,h)=>ell(p,m,[0,y,0],[w,h,d],null,CYL(24));
  // Each original design has a distinct costume silhouette and separate layered geometry.
  const garment=s.outfitStyle;
  const feminine=s.gender==="female";
  const softFace=feminine?.78+(identity.length%5)*.055:0;
  const short=["work-tunic","field-tunic","travel-vest","courier-vest","work-apron","harbor-apron"].includes(garment);
  const wide=["mentor-robe","woven-wrap","sky-cloak","garden-apron","sand-wrap"].includes(garment);
  // Layered modest drape, broader hem on the existing garment, not a body-shape exaggeration.
  const hem=feminine?(wide?.43:short?.57:.50):(short?.77:wide?.43:.55), width=feminine?(wide?.44:short?.36:.39):(short?.30:wide?.44:.37);
  band(torso,skin,1.56,.106,.106,.25);
  loft(torso,cloth,[[hem,0,0,width,.22],[hem+.065,0,0,width,.225],[.98,0,0,.25,.18],[1.11,0,0,.205,.155],[1.4,0,0,.28,.2],[1.48,0,0,.27,.15],[1.55,0,0,.11,.11]],.055);
  loft(torso,trim,[[hem-.01,0,0,width+.002,.227],[hem+.05,0,0,width+.002,.227]],.055);
  band(torso,leather,1.04,.25,.204,.065);
  add(torso,BOX(),metal,[0,1.04,.215],[.077,.049,.026]);
  // Outfit-specific trim and useful gear, never magical or combat weapons.
  const sash=group(torso,"WovenMantle",.03,1.21,.186);
  sash.rotation.z=identity==="scripture-sariah"?.55:-.54;
  if(["work-tunic","field-tunic","woven-wrap","sand-wrap","mentor-robe","archive-cloak"].includes(garment)){
  ell(sash,trim,[0,0,0],[.14,.35,.07]);
  ell(sash,linen,[0,0,.035],[.081,.31,.021]);
  for(let k=-2;k<=2;k++)add(sash,BOX(),trim,[0,k*.105,.057],[.145,.016,.014]);
  }
  const costume=group(torso,"AdventureOutfit");
  if(feminine){
    const drape=group(costume,"LayeredWovenHem");
    loft(drape,cloth,[[hem+.075,0,.015,width+.012,.239],[hem+.15,0,.015,width-.015,.236],[.95,0,.025,.269,.21]],.035);
    for(const side of [-1,1])ell(drape,trim,[side*.13,hem+.18,.231],[.018,.13,.015],[0,0,side*.10]);
  }
  if(garment==="patterned-coat"){
    const colors=["#ad6253","#ddb969","#658b83","#72678f"];
    for(let i=0;i<4;i++)loft(costume,mat("CoatStripe"+i,colors[i]),[[.57+i*.19,0,0,.35-i*.025,.235],[.73+i*.19,0,0,.35-i*.025,.235]],.045);
  }else if(garment.includes("apron")){
    const a=group(costume,"Apron",0,.98,.205);
    loft(a,linen,[[-.42,0,.04,.245,.035],[-.33,0,.02,.24,.035],[.13,0,0,.14,.04],[.34,0,-.03,.125,.045]],.04);
    add(a,BOX(),trim,[0,-.18,.045],[.26,.15,.027]);
    for(const side of [-1,1])add(costume,BOX(),leather,[side*.12,1.34,.177],[.045,.32,.027],[0,0,side*.2]);
  } else if(garment.includes("vest")||garment.includes("coat")){
    for(const side of [-1,1]){
      loft(costume,leather,[[.89,side*.12,.10,.117,.105],[1.21,side*.13,.125,.10,.09],[1.48,side*.12,.06,.13,.09]],.035);
      add(costume,BOX(),trim,[side*.10,1.18,.238],[.028,.48,.025]);
      for(let y=1.05;y<=1.37;y+=.10)sphere(costume,metal,side*.067,y,.26,.018,.018,.014);
    }
  } else if(garment.includes("cape")||garment.includes("cloak")){
    loft(costume,trim,[[hem-.11,0,-.29,.39,.10],[.98,0,-.23,.33,.115],[1.4,0,-.13,.31,.14],[1.49,0,-.05,.22,.15]],.11);
    for(const side of [-1,1])ell(costume,trim,[side*.24,1.43,.015],[.16,.09,.21]);
  } else if(garment==="sand-wrap"||garment==="woven-wrap"){
    add(costume,BOX(),trim,[0,.78,.23],[.45,.065,.035]);
    for(let i=0;i<5;i++)add(costume,BOX(),linen,[(i-2)*.075,hem+.13,.24],[.034,.12,.022]);
  } else if(garment==="sky-cloak"){
    for(const side of [-1,1])sphere(costume,metal,side*.23,1.44,.16,.07,.045,.07);
  }
  if(["mentor-robe","woven-wrap","archive-cloak","travel-cloak"].includes(garment)){
    loft(torso,trim,[[.72,0,-.15,.34,.09],[1.05,0,-.16,.32,.12],[1.39,0,-.13,.31,.14],[1.49,0,-.05,.22,.15]],.06);
    for(const side of [-1,1])ell(torso,trim,[side*.225,1.415,.02],[.16,.10,.21],[0,0,side*.4]);
  }
  for(const side of [-1,1]){
    const suffix=side<0?"L":"R";
    const leg=group(root,"Leg"+suffix,.15*side,.91);
    leg.rotation.z=side*.1;
    const knee=group(leg,"Knee"+suffix,0,-.431,0);
    const foot=group(knee,"Ankle"+suffix,0,-.36,0);
    const lower=short?leather:linen;
    ell(leg,lower,[0,-.224,0],[.103,.301,.104]);
    ell(knee,lower,[0,-.05,0],[.092,.139,.103]);
    ell(knee,skin,[0,-.218,.01],[.077,.19,.09]);
    ell(foot,leather,[0,-.049,.075],[.11,.05,.166]);
    ell(foot,skin,[0,0,.105],[.087,.06,.131]);
    for(let i=0;i<2;i++)add(foot,BOX(),leather,[0,.021+i*.05,.112-i*.045],[.15,.025,.027],[0,0,(i?-.45:.45)]);
    const arm=group(torso,"Arm"+suffix,.255*side,1.415);
    arm.rotation.z=side*.3;
    const longSleeves=garment.includes("cloak")||garment.includes("coat")||garment==="mentor-robe";
    ell(arm,cloth,[0,longSleeves?-.16:-.10,0],[.113,longSleeves?.28:.19,.122]);
    band(arm,trim,-.24,.092,.095,.035);
    const forearm=group(arm,"Forearm"+suffix,0,-.245,0);
    ell(forearm,skin,[0,-.128,0],[.068,.148,.073]);
    const hand=group(forearm,"Hand"+suffix,0,-.280,0);
    // Rounded mitten-like hand with gently separated compact curled digits.
    // Keep the shared grip socket at its original position; fingers wrap around it,
    // rather than placing large knuckles on the outside of the prop.
    ell(hand,skin,[0,-.025,.014],[.061,.074,.043]);
    const fingers=group(hand,"Fingers"+suffix);
    for(let i=0;i<4;i++){
      const y=-.068+i*.023;
      // Continuous overlapping side / knuckle / fingertip contour.
      ell(fingers,skin,[side*.047,y,.041],[.024,.0145,.031],[0,0,-side*.08]);
      ell(fingers,skin,[side*.038,y-.003,.070],[.026,.014,.029],[0,0,side*.10]);
      ell(fingers,skin,[side*.013,y-.004,.088],[.023,.0135,.015],[0,0,side*.13]);
    }
    // An opposing thumb closes the grasp without a detached bulge.
    ell(hand,skin,[-side*.035,-.003,.034],[.026,.036,.026],[0,0,side*.42]);
    ell(hand,skin,[-side*.033,-.024,.066],[.020,.027,.021],[0,0,-side*.20]);
    ell(hand,skin,[-side*.016,-.037,.084],[.022,.018,.016],[0,0,-side*.25]);
    if(side===1)group(hand,"GripSocketR",...RIGHT_GRIP);
  }
  // Shared detailed face, then unique anchored sculpted hair.
  sphere(head,hair,0,.25,-.04,.60,.55,.48);
  sphere(head,hair,0,.24,.10,.57,.51,.49);
  sculptFace(head,skin,iris,ink,shine,blush,softFace);
  const Hair=group(head,"ScriptureHair");
  const long=["long-gray","shoulder","shawl","side-braid","double-braids","half-up"].includes(s.hairStyle)||(feminine&&s.hairStyle==="headband");
  for(const side of [-1,1]){
    sphere(head,skin,side*.49,.08,.25,.078,.10,.075);
    sphere(Hair,hair,side*.46,.23,.37,.103,.20,.12,side*.17);
    if(long||s.hairStyle==="tied-back")sphere(Hair,hair,side*.45,-.07,.06,.13,.37,.145,side*.15);
  }
  const layers=["cropped","side-part","headband"].includes(s.hairStyle)?4:7;
  for(let i=0;i<layers;i++){
    const x=(i-(layers-1)/2)*.12,z=.58-x*x*.9;
    const y=.47+(.07*Math.cos(i*1.55));
    if(feminine){
      // Smooth, softly swept locks instead of the shared angular fringe. The placement varies by style/identity.
      const part=identity==="ot-ruth"||identity==="nt-tabitha"||identity==="nt-mary-magdalene"?-1:1;
      const curl=s.hairStyle==="short-curls"||s.hairStyle==="half-up";
      const sweep=.085*Math.cos((i+.5)*.65)+part*x*.13;
      sphere(Hair,hair,x,.57+sweep,z-.055,curl?.125:.105,curl?.124:.136,.100,-part*.47+x*.38);
      if(!curl)sphere(Hair,hair,x-part*.03,.47+sweep,z-.03,.085,.100,.070,-part*.56);
    }else if(["wavy","curly-bob","short-curls"].includes(s.hairStyle))sphere(Hair,hair,x,.61,z-.06,.13,.13,.13);
    else if(s.hairStyle==="short-gray"||s.hairStyle==="cropped")sphere(Hair,hair,x,.59,z-.065,.13,.085,.12,-x);
    else loft(Hair,hair,[[y,x+.04,z,0,0],[y+.04,x+.025,z,.067,.033],[.63,x-.02,z-.08,.09,.06],[.76,x*.63,z-.29,.08,.07],[.78,x*.63,z-.33,0,0]]);
  }
  if(["high-bun","low-bun","half-up"].includes(s.hairStyle)){
    const y=s.hairStyle==="high-bun"?(feminine?.86:.73):s.hairStyle==="low-bun"?.03:.43;
    const offset=feminine?(identity==="nt-phoebe"?-.13:identity==="ot-deborah"?.09:0):0;
    sphere(Hair,hair,offset,y,feminine?-.23:-.42,.25,.21,.22);
    sphere(Hair,trim,offset,y-.14,feminine?-.28:-.46,.22,.035,.20);
    if(feminine&&s.hairStyle==="low-bun"){sphere(Hair,hair,-.46,.04,.02,.18,.19,.15);sphere(Hair,trim,-.47,.09,.05,.16,.028,.13);}
    if(feminine&&s.hairStyle==="half-up")for(const side of [-1,1])for(let j=0;j<4;j++)sphere(Hair,hair,side*(.47+.025*Math.sin(j)),.12-j*.095,.22,.10,.12,.10,side*.30);
  }
  if(["side-braid","double-braids","braided-crown"].includes(s.hairStyle)){
    const sides=s.hairStyle==="side-braid"?[identity==="nt-tabitha"?-1:1]:[-1,1];
    for(const side of sides)for(let i=0;i<8;i++){
      const crown=s.hairStyle==="braided-crown";
      const y=crown?.57+.16*Math.sin(i*Math.PI/7):.33-i*.092;
      const x=crown?(side*(.49-i*.06)):side*(.49+.025*Math.sin(i*1.5));
      sphere(Hair,hair,x,y,crown?(feminine?.40-x*x*.25:.07):.34,.09,.075,.085,side*(i%2?.6:-.6));
      if(i===7&&!crown)sphere(Hair,trim,x,y-.04,.31,.085,.035,.08);
    }
  }
  if(feminine&&["high-bun","low-bun","short-curls","headband","braided-crown","half-up"].includes(s.hairStyle)){
    for(const side of [-1,1]){
      const count=s.hairStyle==="short-curls"?4:s.hairStyle==="headband"?5:s.hairStyle==="half-up"?4:3;
      for(let j=0;j<count;j++)sphere(Hair,hair,side*(.44+.02*Math.cos(j)),.29-j*.11,.32,.092,.105,.105,side*.22);
    }
  }
  if(["headband","hood"].includes(s.hairStyle)){
    const cover=group(head,"TravelHeadwear");
    if(s.hairStyle==="headband"){
      add(cover,new T.TorusGeometry(.5,.055,8,36),trim,[0,.43,.04],null,[Math.PI/2,0,0]);
      sphere(cover,metal,.42,.43,.39,.07,.055,.045);
    }else{
      sphere(cover,cloth,0,.40,-.15,.65,.47,.49);
      for(const side of [-1,1])sphere(cover,trim,side*.49,.10,.19,.12,.32,.20,side*.1);
    }
  }
  if(s.hairStyle==="tied-back"){
    sphere(Hair,hair,0,.31,-.49,.18,.17,.16);
    sphere(Hair,hair,0,-.02,-.54,.14,.34,.14);
    sphere(Hair,trim,0,.18,-.54,.15,.044,.15);
  }
  if(s.hairStyle==="shawl"){
    const veil=group(head,"HeadShawl");
    sphere(veil,trim,0,.56,-.05,.64,.29,.53);
    for(const side of [-1,1])sphere(veil,trim,side*.53,-.05,.02,.13,.56,.21,side*.13);
    for(const side of [-1,1])sphere(veil,cloth,side*.51,.13,.27,.085,.30,.075,side*.12);
    if(feminine){const side=identity==="nt-mary-magdalene"?-1:1;loft(veil,cloth,[[-.60,side*.53,.12,.10,.07],[-.28,side*.53,.15,.13,.08],[.30,side*.50,.17,.11,.08]],.055);}

  }
  // Optional signature-compatible wardrobe variants share the existing controlled rig naming.
  const customHair={};for(const id of ["short","tails","buns","spikes"])customHair[id]=group(head,"Hair_"+id);
  for(let i=-3;i<=3;i++){
    sphere(customHair.short,hair,i*.12,.59,.50-i*i*.01,.095,.075,.085,-i*.12);
    sphere(customHair.spikes,hair,i*.12,.65,.49-i*i*.015,.105,.105,.095,-i*.12);
  }
  for(const side of [-1,1]){
    sphere(customHair.buns,hair,side*.35,.63,-.17,.21,.20,.18,side*.15);
    for(let i=0;i<6;i++)sphere(customHair.tails,hair,side*.48,.27-i*.103,.28,.092,.085,.085,side*(i%2?.45:-.45));
    sphere(customHair.tails,trim,side*.48,-.3,.28,.086,.036,.08);
  }
  for(let i=-2;i<=2;i++)sphere(customHair.buns,hair,i*.15,.56,.49-i*i*.017,.113,.075,.08,-i*.1);
  if(["scripture-lehi","scripture-king-benjamin","scripture-moroni","ot-moses","ot-samuel","nt-paul"].includes(identity)){
    const beard=group(head,"Beard");
    const length=["scripture-lehi","ot-moses"].includes(identity)?.39:["scripture-king-benjamin","ot-samuel"].includes(identity)?.22:.16;
    loft(beard,hair,[[-.22-length,0,.30,0,0],[-.13-length,0,.38,.14,.09],[-.12,0,.46,.33,.16],[-.02,0,.48,.36,.105]]);
    for(const side of [-1,1])sphere(beard,hair,side*.12,-.043,.63,.115,.033,.045,side*.21);
  }
  if(garment==="guard-armor"){
    // Original fantasy guardian outfit without combat accessories.
    for(const side of [-1,1])ell(torso,leather,[side*.29,1.42,.07],[.17,.10,.19],[0,0,side*.35]);
    for(let y=1.12;y<=1.39;y+=.09)for(let column=-1;column<=1;column++)ell(torso,metal,[column*.104,y,.211],[.074,.042,.032]);
  }
  const overlay=group(torso,"Outfit_armor");
  loft(overlay,leather,[[1.03,0,.105,.23,.11],[1.19,0,.115,.24,.12],[1.43,0,.05,.26,.13],[1.49,0,.0,.22,.12]],.02);
  for(let y=1.1;y<=1.4;y+=.09)for(const side of [-1,1])sphere(overlay,trim,side*.103,y,.247,.07,.036,.025);
  const wrap=group(torso,"Outfit_scarf");
  sphere(wrap,trim,0,1.485,.01,.245,.083,.155);
  const drape=group(wrap,"DrapedScarf",-.17,1.27,.23);drape.rotation.z=.23;ell(drape,trim,[0,0,0],[.085,.26,.042]);
  const cape=group(torso,"Outfit_suit");
  loft(cape,cloth,[[.42,0,-.30,.38,.10],[.98,0,-.22,.32,.12],[1.41,0,-.13,.31,.14],[1.50,0,-.04,.22,.12]],.07);
  for(const side of [-1,1])sphere(cape,metal,side*.235,1.43,.18,.04,.04,.023);
  const headband=group(head,"Item_hat");
  add(headband,new T.TorusGeometry(.52,.045,8,36),trim,[0,.46,.055],null,[Math.PI/2,0,0]);
  sphere(headband,metal,0,.45,.57,.071,.045,.028);
  const brooch=group(torso,"Item_glasses");
  sphere(brooch,metal,-.20,1.39,.228,.055,.055,.025);
  sphere(brooch,mat("BroochStone","#6f9b97"),-.20,1.39,.251,.031,.031,.012);
  const charm=group(torso,"Item_crown");
  add(charm,new T.TorusGeometry(.04,.012,7,16),metal,[.17,.99,.225]);
  add(charm,new T.OctahedronGeometry(1),trim,[.17,.91,.23],[.039,.075,.028]);
  if(s.masteryTier==="Rare"){
    const crown=group(head,"MasteryRoyalCirclet");
    add(crown,new T.TorusGeometry(.45,.035,8,40),metal,[0,.55,.02],null,[Math.PI/2,0,0]);
    for(let i=-1;i<=1;i++)add(crown,new T.OctahedronGeometry(1),trim,[i*.16,.66,.37],[.075,.13,.045]);
    sphere(crown,mat("MasteryTurquoise","#118c9d"),0,.62,.428,.055,.07,.035);
  }
  if(s.masteryTier==="Epic"||s.masteryTier==="Legendary"){
    for(const side of [-1,1])for(let i=0;i<2;i++)add(torso,BOX(),trim,[side*.15,1.11+i*.07,.20],[.13,.024,.024]);
  }
  const socket=root.getObjectByName("GripSocketR");
  const grip=gripPoint(s);
  const prop=group(socket,"ScriptureProp",-grip.x,-grip.y,-grip.z);
  group(prop,"PropGripPoint",grip.x,grip.y,grip.z);
  const rod=(p,m,x,y,z,r,h)=>ell(p,m,[x,y,z],[r,h,r],null,CYL(12));
  switch(s.prop){
    case "mallet":
      rod(prop,wood,.07,-.03,0,.029,.42);
      add(prop,BOX(),wood,[.07,.19,0],[.27,.13,.12],[0,0,.13]);break;
    case "liahona":case "compass":
      sphere(prop,metal,0,.08,.012,.145,.145,.145);
      add(prop,new T.TorusGeometry(.15,.011,8,28),leather,[0,.08,.012],null,[0,0,.3]);
      for(let i=0;i<2;i++)add(prop,BOX(),trim,[0,.08,.157],[.14,.018,.012],[0,0,i?1.0:-.57]);break;
    case "basket":
      loft(prop,wood,[[-.13,0,0,.11,.075],[.02,0,0,.18,.11],[.09,0,0,.18,.11]],.02);
      add(prop,new T.TorusGeometry(.16,.022,6,22,Math.PI),wood,[0,.09,0]);
      for(let i=0;i<3;i++)sphere(prop,linen,0,-.04+i*.047,.01,.18,.011,.12);break;
    case "scroll":case "letter":
      add(prop,BOX(),linen,[0,.04,.01],[.26,.31,.04],[0,0,-.13]);
      for(const direction of [-1,1])rod(prop,wood,0,.04+direction*.156,.03,.027,.245).rotation.z=Math.PI/2;
      for(let i=0;i<3;i++)add(prop,BOX(),trim,[0,-.02+i*.058,.034],[.14,.013,.01]);if(s.masteryTier==="Legendary")sphere(prop,mat("MasteryWaxSeal","#a74031"),.04,-.055,.034,.044,.044,.018);break;
    case "staff":
      rod(prop,wood,.04,.49,0,.026,1.35);
      add(prop,new T.TorusGeometry(.12,.027,7,20,Math.PI/1.1),wood,[.16,1.12,0],null,[0,0,Math.PI*.09]);break;
    case "banner":
      rod(prop,wood,.16,.54,0,.026,1.31);
      const banner=group(prop,"LibertyBanner",.16,.94,0);
      loft(banner,linen,[[-.22,.16,.01,.17,.02],[.08,.16,0,.17,.024],[.11,.16,0,.17,.02]],.12);
      for(let i=0;i<3;i++)add(banner,BOX(),trim,[.15,-.1+i*.065,.031],[.16,.018,.013]);
      break;
    case "plates":case "tablets":
      for(let i=0;i<5;i++)add(prop,BOX(),metal,[0,-.09+i*.038,0],[.29,.028,.19],[0,.09,0]);
      for(const side of [-1,1])add(prop,new T.TorusGeometry(.047,.009,7,16),leather,[-.15,.01,side*.058],null,[0,Math.PI/2,0]);break;
    case "palm-leaf":
      rod(prop,wood,.04,.14,0,.018,.42).rotation.z=-.4;
      for(let i=0;i<5;i++)for(const side of [-1,1])sphere(prop,mat("Palm","#6b9b51"),.04+side*(.10+i*.005),.15+i*.052,.04,.12,.037,.022,side*.62);
      break;
    case "grain":
      for(let i=-2;i<=2;i++){
        rod(prop,wood,.03+i*.045,.105,0,.012,.34).rotation.z=i*.15;
        for(let j=0;j<3;j++)sphere(prop,mat("Grain","#d5b363"),.03+i*.045,.22+j*.055,.04,.029,.041,.025,i*.2);
      }break;
    case "scepter":
      rod(prop,metal,.04,.26,0,.028,.64);
      sphere(prop,metal,.04,.62,0,.071,.07,.071);
      sphere(prop,trim,.04,.65,.045,.038,.04,.029);break;
    case "folded-cloth":
      for(let i=0;i<3;i++)add(prop,BOX(),i%2?trim:linen,[.035,-.06+i*.055,.031],[.27,.046,.19],[0,i*.08,0]);
      break;
    case "bread-basket":case "fish-basket":
      loft(prop,wood,[[-.13,0,0,.12,.075],[.03,0,0,.18,.12],[.09,0,0,.18,.12]],.05);
      add(prop,new T.TorusGeometry(.16,.02,6,22,Math.PI),wood,[0,.09,0]);
      for(let i=-1;i<=1;i++)sphere(prop,s.prop==="bread-basket"?mat("Bread","#d1a66b"):mat("Fish","#97b4b4"),i*.085,.07,.04,.063,.046,.07,i*.3);
      break;
    case "timbrel":
      add(prop,new T.TorusGeometry(.13,.025,8,24),wood,[.03,.1,.03]);
      sphere(prop,linen,.03,.1,.025,.113,.113,.018);
      for(let i=0;i<6;i++)sphere(prop,metal,.03+.13*Math.cos(i*Math.PI/3),.10+.13*Math.sin(i*Math.PI/3),.035,.022,.022,.013);break;
    case "straight-staff":
      rod(prop,s.masteryTier==="Epic"?metal:wood,.06,.48,0,.026,1.35);if(s.masteryTier==="Epic"){sphere(prop,metal,.06,1.18,0,.06,.065,.06);sphere(prop,trim,.06,1.22,.03,.04,.045,.03);}break;
    case "oil-vessel":case "spice-jar":
      sphere(prop,mat("Clay","#bb8b65"),.02,-.015,0,.14,.16,.12);
      rod(prop,trim,.02,.14,0,.062,.095);
      sphere(prop,wood,.02,.19,0,.061,.025,.061);break;
    case "harp":
      add(prop,new T.TorusGeometry(.15,.026,8,22,Math.PI*1.45),wood,[.02,.09,0],null,[0,0,-.6]);
      rod(prop,wood,.13,.02,0,.026,.29).rotation.z=-.54;
      for(let i=0;i<4;i++)add(prop,BOX(),trim,[-.065+i*.046,.085,0],[.009,.24-i*.03,.01]);break;
    case "tablet":
      add(prop,BOX(),wood,[.03,.06,.02],[.25,.29,.045],[0,0,-.10]);
      for(let i=0;i<3;i++)add(prop,BOX(),trim,[.03,-.02+i*.057,.045],[.15,.012,.01]);break;
    case "serving-tray":
      ell(prop,wood,[.03,.025,.02],[.20,.035,.13],null,CYL(24));
      for(let i=-1;i<=1;i++)sphere(prop,mat("Bread","#d1a66b"),.03+i*.10,.075,.02,.063,.05,.075);break;
    case "fabric-bolt":
      rod(prop,mat("PurpleCloth","#8063a3"),.03,.07,0,.10,.33).rotation.z=-.38;
      rod(prop,linen,.03,.07,.0,.034,.37).rotation.z=-.38;break;
    case "fishing-net":
      add(prop,new T.TorusGeometry(.14,.018,7,24),wood,[.03,.09,0]);
      for(let i=-1;i<=1;i++)for(const side of [-1,1])add(prop,BOX(),linen,[.03+i*.045,.09,.014],[.009,.20,.009],[0,0,side*.6]);break;
    case "coin-pouch":
      sphere(prop,leather,.03,-.015,0,.13,.14,.095);
      band(prop,trim,.10,.075,.064,.04);sphere(prop,metal,.09,.03,.09,.042,.042,.018);break;
    case "scope":
      rod(prop,metal,.04,.12,0,.066,.36).rotation.z=-.62;
      sphere(prop,metal,.15,.27,.02,.085,.07,.085);
      sphere(prop,mat("Glass","#90c9cf"),.18,.30,.035,.064,.056,.064);break;
    case "seashell":
      sphere(prop,linen,.02,.03,0,.15,.105,.09);
      for(let i=-2;i<=2;i++)sphere(prop,trim,.02+i*.047,.09-i*i*.009,.025,.029,.10,.05,i*.22);break;
    case "herb-pouch":
      sphere(prop,leather,.02,-.02,0,.145,.16,.09);
      band(prop,trim,.10,.1,.065,.035);
      for(let i=-1;i<=1;i++)sphere(prop,mat("Leaf","#69934b"),.02+i*.065,.18,.04,.048,.13,.025,i*.45);break;
    case "map":
      add(prop,BOX(),linen,[.04,.08,.02],[.3,.28,.035],[0,0,.24]);
      for(let i=0;i<4;i++)add(prop,BOX(),trim,[.015+i*.028,.03+i*.045,.048],[.12,.009,.009],[0,0,(i%2?-.5:.6)]);break;
    case "lantern":
      add(prop,BOX(),leather,[.02,-.07,.02],[.23,.045,.19]);
      add(prop,BOX(),metal,[.02,.17,.02],[.23,.055,.19]);
      sphere(prop,mat("LanternGlow","#f8d48a"),.02,.05,.02,.085,.10,.065);
      for(const x of [-.08,.12])for(const z of [-.06,.1])rod(prop,wood,x,.05,z,.018,.21);
      add(prop,new T.TorusGeometry(.085,.016,7,24,Math.PI),metal,[.02,.22,0]);break;
    case "spindle":
      rod(prop,wood,.025,.07,0,.022,.37).rotation.z=-.20;
      band(prop,trim,.03,.95*.105,.10,.045);sphere(prop,linen,.02,.10,.01,.085,.12,.075);break;
    case "stone":
      add(prop,new T.DodecahedronGeometry(1),mat("Slate","#a5b1b5"),[.03,.045,.03],[.13,.105,.085],[.4,.2,.2]);break;
    case "star-chart":
      add(prop,BOX(),mat("Chart","#53627f"),[.04,.07,.02],[.3,.30,.035],[0,0,-.13]);
      for(const [x,y] of [[-.04,-.02],[.07,.06],[-.02,.16],[.12,.18]])sphere(prop,metal,x,y,.047,.017,.017,.012);break;
    case "watering-jug":
      sphere(prop,mat("Clay","#c78c6e"),.02,-.015,0,.14,.17,.12);
      rod(prop,trim,.02,.14,0,.065,.10);
      add(prop,new T.TorusGeometry(.09,.022,7,24,Math.PI*1.4),wood,[.14,0,0],null,[0,0,-Math.PI/2]);break;
    case "rope":
      for(let i=0;i<4;i++)add(prop,new T.TorusGeometry(.115,.021,7,24),trim,[.03,-.055+i*.045,.02],null,[.23,0,.16]);break;
    case "satchel":
      add(prop,BOX(),leather,[.02,.01,.02],[.25,.25,.13]);
      sphere(prop,trim,.02,.10,.09,.13,.06,.025);
      add(prop,BOX(),metal,[.02,.035,.113],[.045,.045,.019]);break;
    case "wooden-plane":
      add(prop,BOX(),wood,[.04,.01,.03],[.28,.105,.14],[0,0,.10]);
      add(prop,new T.TorusGeometry(.072,.017,7,20,Math.PI),leather,[.05,.07,.03]);break;
  }
  applyRestPose(root,s);
  return {root,torso,head};
}

export function scriptureClips(clips,spec){return riggedScriptureClips(clips,spec);}
