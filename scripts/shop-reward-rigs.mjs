// Original cosmetic meshes; rig anchors allow accessories to follow animation.
import * as T from "three";
import {SHOP_ITEMS} from "../src/lib/shopCatalog.ts";
const sph=new T.SphereGeometry(1,10,8), gem=new T.OctahedronGeometry(1), ring=new T.TorusGeometry(1,.045,6,28), cone=new T.ConeGeometry(1,1,8);
const materials=new Map();
function mat(color){if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({name:"Shop_"+color.slice(1),color,roughness:.75}));return materials.get(color);}
function mesh(p,geo,col,x,y,z,w,h,d,rz=0,rx=0){const m=new T.Mesh(geo,mat(col));m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.set(rx,0,rz);p.add(m);return m;}
const ell=(p,c,x,y,z,w,h,d,r=0)=>mesh(p,sph,c,x,y,z,w,h,d,r);
const jewel=(p,c,x,y,z,w,h,d,r=0)=>mesh(p,gem,c,x,y,z,w,h,d,r);
const gold="#dfaf4b",ivory="#fff5df",ink="#302840",mint="#62e7d4",blue="#498beb",purple="#8f69e4",scarlet="#bc3948",cedar="#41734b";
function star(p,x,y,z,c,size){jewel(p,c,x,y,z,size*.23,size,size*.22);jewel(p,c,x,y,z,size*.23,size,size*.22,Math.PI/2);jewel(p,ivory,x,y,z+.02,size*.14,size*.52,size*.13,Math.PI/4);}
function group(p,id){const g=new T.Group();g.name="Reward_"+id;p.add(g);return g;}
export function addShopRewards(r,s,scripture){
 const head=r.head??r.root.getObjectByName("Head"),torso=r.torso??r.root.getObjectByName("Torso");
 if(!head||!torso)throw Error("Missing shop attachment anchor "+s.id);
 for(const i of SHOP_ITEMS){
  if(r.root.getObjectByName("Reward_"+i.id))continue;
  const p=group(i.slot==="hair"?head:torso,i.id);
  if(i.slot==="pet"){
   const x=scripture?-.63:-.75,y=scripture?.66:.74,z=.42;
   const lamb=i.id==="little-lamb",sparrow=i.id==="desert-sparrow",dove=i.id==="peace-dove";
   const c=lamb?ivory:dove?"#f8fcff":sparrow?"#b98a55":i.id==="puff"?mint:"#f58b43";
   ell(p,c,x,y,z,.14,.13,.13);
   ell(p,lamb?"#b58c74":c,x,y+.11,z+.055,.09,.09,.085);
   for(const d of [-1,1]){
     ell(p,ink,x+d*.038,y+.12,z+.126,.013,.018,.012);
     if(lamb){ell(p,c,x+d*.07,y+.15,z+.04,.053,.063,.061,d*.6);ell(p,"#b58c74",x+d*.06,y-.11,z+.04,.032,.065,.032);ell(p,ivory,x+d*.095,y-.01,z,.067,.08,.071);}
     else if(dove||sparrow){ell(p,dove?"#e0eff5":"#93633d",x+d*.14,y+.01,z,.075,.14,.045,-d*.95);for(let k=0;k<3;k++)ell(p,c,x+d*(.13+.027*k),y+.04+.025*k,z+.012,.032,.09,.021,-d*.92);}
     else jewel(p,c,x+d*.067,y+.19,z,.034,.06,.035,d*.4);
   }
   if(dove||sparrow){mesh(p,cone,gold,x,y+.085,z+.15,.033,.073,.032,0,Math.PI/2);ell(p,c,x,y-.03,z-.12,.062,.042,.14);}
   else ell(p,"#d0a98a",x,y+.075,z+.135,.032,.025,.024);
  } else if(i.slot==="hair"){
   // Head-local dimensions. Scripture heads use their authored .68 scale.
   const ry=scripture?.40:.42, rx=scripture?.52:.62, z=.45;
   const c=i.id==="olive-wreath"?cedar:i.id==="lily-crown"?ivory:i.id==="sapphire-band"?gold:mint;
   for(let k=0;k<9;k++){const a=-1.3+2.6*k/8,x=Math.sin(a)*rx,y=ry+.20*Math.cos(a);
    if(i.id==="olive-wreath"){ell(p,c,x,y,z,.059,.12,.026,-a-.4);if(k%2===0)ell(p,gold,x,y-.045,z+.04,.029,.029,.024);}
    else if(i.id==="lily-crown"){for(let q=0;q<5;q++){const a2=q*Math.PI*2/5;ell(p,c,x+Math.cos(a2)*.047,y+Math.sin(a2)*.047,z,.031,.054,.02,a2-Math.PI/2);}ell(p,gold,x,y,z+.025,.029,.029,.025);}
    else if(i.id==="sapphire-band"){ell(p,c,x,y-.04,z,.095,.048,.045);if(k%2===0)jewel(p,blue,x,y,z+.048,.058,.077,.043);}
    else ell(p,c,x,y,z,.052,.10,.042,-a);
   }
  }else if(i.slot==="outfit"){
   const c=i.id==="jordan-blue"?blue:i.id==="cedar-green"?cedar:i.id==="scarlet-sash"?scarlet:purple;
   const width=scripture?.28:.31,front=scripture?.23:.34;
   for(const d of [-1,1]){ell(p,c,d*width,1.37,.05,.17,.10,.22);ell(p,gold,d*width,1.36,front+.04,.055,.055,.035);}
   if(i.id==="scarlet-sash"){for(let k=0;k<7;k++)ell(p,k%2?c:scarlet,-width+.075*k,1.4-.08*k,front+.03,.087,.11,.043,-.7);}
   else for(const d of [-1,1]){ell(p,c,d*.17,1.14,-.26,.245,.52,.084,d*.12);ell(p,gold,d*.24,.88,-.33,.032,.32,.023,d*.12);ell(p,c,d*.22,1.21,front,.075,.22,.04,d*.22);}
   jewel(p,gold,0,1.28,front+.05,.064,.074,.045);
  } else{
   const c=i.id==="dawn-rays"?gold:i.id==="bethlehem-star"?ivory:i.id==="night-sky"?"#9ea8ff":i.id==="wings"?mint:gold;
   for(const d of [-1,1]){
    for(let k=0;k<3;k++){
      const x=d*(.55+.055*k),y=1.55-.18*k,z=.08;
      if(i.id==="dawn-rays")ell(p,c,x,y,z,.024,.15,.024,-d*(.5+k*.24));
      else if(i.id==="bethlehem-star")star(p,x,y,z,c,.11-k*.02);
      else if(i.id==="night-sky")star(p,x,y,z,c,.052+.013*k);
      else jewel(p,c,x,y,z,.04,.065,.035);
    }
   }
  }
 }
 if(scripture)for(const id of ["spark","wings","nova"]){const p=group(torso,id);for(const d of [-1,1]){if(id==="wings")for(let k=0;k<3;k++)ell(p,mint,d*(.39+.06*k),1.25-.10*k,-.23,.06,.24,.044,-d*(.65+k*.15));else for(let k=0;k<3;k++)star(p,d*(.50+.06*k),1.56-.14*k,.12,gold,id==="nova"?.095:.045);}}
}
