// New original low-poly educational models, separate from the existing fantasy rigs.
import * as T from "three";

export function buildScriptureHero(s, H) {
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
  // A separate dress/robe silhouette rather than fantasy costume or animal ears.
  band(torso,skin,1.56,.106,.106,.25);
  loft(torso,cloth,[[.48,0,0,.38,.22],[.54,0,0,.38,.225],[.89,0,0,.25,.18],[1.11,0,0,.2,.155],[1.4,0,0,.28,.2],[1.48,0,0,.27,.15],[1.55,0,0,.11,.11]],.055);
  loft(torso,trim,[[.47,0,0,.382,.227],[.53,0,0,.382,.227]],.055);
  band(torso,leather,1.04,.25,.204,.065);
  add(torso,BOX(),metal,[0,1.04,.215],[.077,.049,.026]);
  // Diagonal woven cloth panel.
  const sash=group(torso,"WovenMantle",.03,1.21,.186);
  sash.rotation.z=s.id==="scripture-sariah"?.55:-.54;
  ell(sash,trim,[0,0,0],[.14,.35,.07]);
  ell(sash,linen,[0,0,.035],[.081,.31,.021]);
  for(let k=-2;k<=2;k++)add(sash,BOX(),trim,[0,k*.105,.057],[.145,.016,.014]);
  if(["scripture-lehi","scripture-king-benjamin","scripture-moroni","scripture-sariah"].includes(s.id)){
    loft(torso,trim,[[.72,0,-.15,.34,.09],[1.05,0,-.16,.32,.12],[1.39,0,-.13,.31,.14],[1.49,0,-.05,.22,.15]],.06);
    for(const side of [-1,1])ell(torso,trim,[side*.225,1.415,.02],[.16,.10,.21],[0,0,side*.4]);
  }
  for(const side of [-1,1]){
    const suffix=side<0?"L":"R";
    const leg=group(root,"Leg"+suffix,.15*side,.91);
    leg.rotation.z=side*.1;
    ell(leg,linen,[0,-.33,0],[.105,.29,.1]);
    ell(leg,skin,[0,-.68,.01],[.077,.19,.09]);
    ell(leg,leather,[0,-.84,.075],[.11,.05,.166]);
    ell(leg,skin,[0,-.79,.105],[.087,.06,.131]);
    for(let i=0;i<2;i++)add(leg,BOX(),leather,[0,-.77+i*.05,.112-i*.045],[.15,.025,.027],[0,0,(i?-.45:.45)]);
    const arm=group(torso,"Arm"+suffix,.255*side,1.415);
    arm.rotation.z=side*.3;
    ell(arm,cloth,[0,-.10,0],[.113,.19,.122]);
    band(arm,trim,-.24,.092,.095,.035);
    ell(arm,skin,[0,-.35,.018],[.07,.18,.074]);
    ell(arm,skin,[0,-.53,.057],[.073,.093,.07]);
    ell(arm,skin,[-side*.052,-.51,.095],[.032,.047,.032]);
  }
  // Shared detailed face, then unique anchored sculpted hair.
  sphere(head,hair,0,.25,-.04,.60,.55,.48);
  sphere(head,hair,0,.24,.10,.57,.51,.49);
  sculptFace(head,skin,iris,ink,shine,blush);
  const Hair=group(head,"ScriptureHair");
  const long=s.hairStyle==="long-gray"||s.hairStyle==="shoulder"||s.hairStyle==="shawl";
  for(const side of [-1,1]){
    sphere(head,skin,side*.49,.08,.25,.078,.10,.075);
    sphere(Hair,hair,side*.46,.23,.37,.103,.20,.12,side*.17);
    if(long||s.hairStyle==="tied-back")sphere(Hair,hair,side*.45,-.07,.06,.13,.37,.145,side*.15);
  }
  const layers=s.hairStyle==="cropped"?4:7;
  for(let i=0;i<layers;i++){
    const x=(i-(layers-1)/2)*.12,z=.58-x*x*.9;
    const y=.47+(.07*Math.cos(i*1.55));
    if(s.hairStyle==="wavy")sphere(Hair,hair,x,.61,z-.06,.13,.13,.13);
    else if(s.hairStyle==="short-gray"||s.hairStyle==="cropped")sphere(Hair,hair,x,.59,z-.065,.13,.085,.12,-x);
    else loft(Hair,hair,[[y,x+.04,z,0,0],[y+.04,x+.025,z,.067,.033],[.63,x-.02,z-.08,.09,.06],[.76,x*.63,z-.29,.08,.07],[.78,x*.63,z-.33,0,0]]);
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
  }
  if(["scripture-lehi","scripture-king-benjamin","scripture-moroni"].includes(s.id)){
    const beard=group(head,"Beard");
    const length=s.id==="scripture-lehi"?.39:s.id==="scripture-king-benjamin"?.22:.16;
    loft(beard,hair,[[-.22-length,0,.30,0,0],[-.13-length,0,.38,.14,.09],[-.12,0,.46,.33,.16],[-.02,0,.48,.36,.105]]);
    for(const side of [-1,1])sphere(beard,hair,side*.12,-.043,.63,.115,.033,.045,side*.21);
  }
  if(s.id==="scripture-captain-moroni"){
    // Defensive layered armor is text-supported; the exact design is imagined.
    for(const side of [-1,1])ell(torso,leather,[side*.29,1.42,.07],[.17,.10,.19],[0,0,side*.35]);
    for(let y=1.12;y<=1.39;y+=.09)for(let column=-1;column<=1;column++)ell(torso,metal,[column*.104,y,.211],[.074,.042,.032]);
  }
  const prop=group(torso,"ScriptureProp",.37,.85,.30);
  const rod=(p,m,x,y,z,r,h)=>ell(p,m,[x,y,z],[r,h,r],null,CYL(12));
  switch(s.prop){
    case "mallet":
      rod(prop,wood,.07,-.03,0,.029,.42);
      add(prop,BOX(),wood,[.07,.19,0],[.27,.13,.12],[0,0,.13]);break;
    case "liahona":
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
      for(let i=0;i<3;i++)add(prop,BOX(),trim,[0,-.02+i*.058,.034],[.14,.013,.01]);break;
    case "staff":
      rod(prop,wood,.04,.49,0,.026,1.35);
      add(prop,new T.TorusGeometry(.12,.027,7,20,Math.PI/1.1),wood,[.16,1.12,0],null,[0,0,Math.PI*.09]);break;
    case "banner":
      rod(prop,wood,.16,.54,0,.026,1.31);
      const banner=group(prop,"LibertyBanner",.16,.94,0);
      loft(banner,linen,[[-.22,.16,.01,.17,.02],[.08,.16,0,.17,.024],[.11,.16,0,.17,.02]],.12);
      for(let i=0;i<3;i++)add(banner,BOX(),trim,[.15,-.1+i*.065,.031],[.16,.018,.013]);
      break;
    case "plates":
      for(let i=0;i<5;i++)add(prop,BOX(),metal,[0,-.09+i*.038,0],[.29,.028,.19],[0,.09,0]);
      for(const side of [-1,1])add(prop,new T.TorusGeometry(.047,.009,7,16),leather,[-.15,.01,side*.058],null,[0,Math.PI/2,0]);break;
  }
  return {root,torso,head};
}

export function scriptureClips(clips){
  // Keep expected shared clip names but use gentle salutes/nods, not theatrical flips.
  const aliases={"Top move":"Bow","Dance":"Wave","Backflip":"Bow","Cheer":"Wave","Win":"Wave"};
  return clips.map((clip)=>{
    const source=clips.find(c=>c.name===aliases[clip.name])||clip;
    const tracks=source.tracks.filter(t=>!t.name.startsWith("Reward_")&&!t.name.startsWith("Ribbon"));
    return new T.AnimationClip(clip.name,source.duration,tracks.map(t=>t.clone()));
  });
}

