import * as T from "three";
import { scriptureHeroMotion } from "../src/lib/scriptureHeroMotion.ts";
const DOWN=new T.Vector3(0,-1,0), UPPER=.245, LOWER=.280;
const v=(a)=>new T.Vector3(...a);
const q=(a)=>new T.Quaternion().setFromEuler(new T.Euler(...a));
export const RIGHT_GRIP=[0,-.035,.075];
export const gripPoint=(spec)=>v(scriptureHeroMotion(spec.id)[2]);
function ik(side,target,worldWrist){
 const shoulder=new T.Vector3(side*.255,1.415,0);
 const axis=target.clone().sub(shoulder);
 const len=T.MathUtils.clamp(axis.length(),.07,UPPER+LOWER-.008);axis.normalize();
 const end=shoulder.clone().addScaledVector(axis,len);
 const pole=new T.Vector3(side*.85,-.52,-.18);
 pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 const along=(UPPER*UPPER-LOWER*LOWER+len*len)/(2*len);
 const elbow=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,UPPER*UPPER-along*along)));
 const upperQ=new T.Quaternion().setFromUnitVectors(DOWN,elbow.clone().sub(shoulder).normalize());
 const lowerWorldQ=new T.Quaternion().setFromUnitVectors(DOWN,end.clone().sub(elbow).normalize());
 return {upper:upperQ,lower:upperQ.clone().invert().multiply(lowerWorldQ),hand:lowerWorldQ.clone().invert().multiply(worldWrist),end};
}
function gesture(spec,phase,kind){
 const [label,style,grip,variation]=scriptureHeroMotion(spec.id);
 const u=Math.sin(Math.PI*phase), sway=Math.sin(phase*Math.PI*2), pulse=Math.sin(phase*Math.PI*4);
 const right=v([.36,1.035,.32]), left=v([-.40,.95,.14]), wrist=[0,0,-.03], leftWrist=[0,0,.1];
 if(kind==="signature"){
  right.add(v([variation[0]*u*.16,variation[1]*u*.35,variation[2]*u*.25]));
  switch(style){
   case "mallet": right.add(v([.025*sway,.15*u+.055*pulse*u,.035*u]));wrist[2]=-.34*u+.32*pulse*u;break;
   case "harp":right.add(v([-.045*u,.10*u,.035*u]));wrist[2]=-.20*u;break;
   case "rhythm":right.add(v([.045*sway,.16*u,.06*u]));wrist[2]=.32*pulse*u;break;
   case "gather":right.add(v([-.04*u,.12*u,.06*u]));wrist[2]=-.30*u;break;
   case "raise":right.add(v([.045*u,.19*u,.015*u]));wrist[2]=-.11*u;break;
   case "read":right.add(v([-.055*u,.11*u,.06*u]));wrist[0]=-.23*u;wrist[2]=-.10*u;break;
   case "staff":right.add(v([.055*u,.085*u,.04*u]));wrist[2]=-.14*u;break;
   case "carry":right.add(v([-.045*u,.105*u,.06*u]));wrist[0]=.04*u;break;
   default:right.add(v([-.035*u,.13*u,.06*u]));wrist[2]=-.14*u;
  }
 }else if(kind==="wave"){left.set(-.49,1.26+.1*u,.20+.1*u);left.x+=.05*pulse*u;leftWrist[2]=.55*sway}
 else if(kind==="run"){left.z=.09+.17*sway;left.y=.96+.07*Math.abs(sway);right.y+=.035*Math.abs(sway);wrist[2]=.04*sway}
 else if(kind==="idle"){right.y+=.012*sway;left.z+=.035*sway}
 const wristQ=q(wrist), R=ik(1,right,wristQ);
 // Contact from the actual prop coordinate frame; the off-hand reaches its supporting
 // edge, or the strings of the harp. With a staff/banner the other hand remains free.
 if(["harp","gather","carry","present","read","rhythm"].includes(style)&&kind==="signature"){
   const touch=style==="harp"?[-.15,.065+.025*pulse,.065]:style==="gather"?[-.12,.065,.035]:style==="carry"?[-.19,-.045,.025]:style==="read"?[-.19,.04,.025]:style==="rhythm"?[-.15,.05+.03*pulse,.04]:[-.14,-.035,.06];
   const contact=R.end.clone().add(v(RIGHT_GRIP).add(v(touch)).applyQuaternion(wristQ));
   left.copy(contact).sub(v(RIGHT_GRIP).applyQuaternion(q(leftWrist)));
 }
 const L=ik(-1,left,q(leftWrist));
 return {ArmR:R.upper,ForearmR:R.lower,HandR:R.hand,ArmL:L.upper,ForearmL:L.lower,HandL:L.hand};
}
export function applyRestPose(root,spec){
 const pose=gesture(spec,0,"idle");
 for(const [node,rotation] of Object.entries(pose))root.getObjectByName(node).quaternion.copy(rotation);
}
const track=(name,times,qs)=>new T.QuaternionKeyframeTrack(name+".quaternion",times,qs.flatMap(q=>q.toArray()));
const eTrack=(name,times,angles)=>track(name,times,angles.map(q));
export function riggedScriptureClips(clips,spec){
 const aliases={"Top move":"Bow","Dance":"Wave","Backflip":"Bow","Cheer":"Wave","Win":"Wave"};
 const jointNames=["ArmR","ForearmR","HandR","ArmL","ForearmL","HandL"];
 function heldTracks(duration,kind){
  const times=Array.from({length:33},(_,i)=>duration*i/32);
  const poses=times.map(t=>gesture(spec,t/duration,kind));
  return jointNames.map(name=>track(name,times,poses.map(p=>p[name])));
 }
 const shared=clips.map(clip=>{
   const source=clips.find(c=>c.name===aliases[clip.name])||clip;
   const keep=source.tracks.filter(t=>!/^(Elbow|Wrist)[LR]\./.test(t.name)&&!t.name.startsWith("Reward_")&&!t.name.startsWith("Ribbon")&&!jointNames.some(j=>t.name.startsWith(j+".")));
   const kind=source.name==="Wave"?"wave":source.name==="Run"?"run":source.name==="Idle"?"idle":"rest";
   return new T.AnimationClip(clip.name,source.duration,[...keep.map(t=>t.clone()),...heldTracks(source.duration,kind)])
 });
 const [label,style,,variation]=scriptureHeroMotion(spec.id);
 const duration=2.4, times=[0,.6,1.2,1.8,2.4], lift=[0,.7,1,.7,0];
 shared.push(new T.AnimationClip(label,duration,[...heldTracks(duration,"signature"),
   eTrack("Head",times,lift.map(k=>[style==="read"?.17*k:.06*k,variation[0]*k,.065*variation[1]*k])),
   eTrack("Torso",times,lift.map(k=>[style==="gather"?.12*k:.02*k,variation[1]*k,variation[2]*k*.30]))
 ]));
 return shared;
}
