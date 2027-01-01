import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {createTugGripPose} from "../src/components/tugGripPose.ts";
function rig(scripture=false){
 const root=new T.Group(),torso=new T.Group();root.add(torso);torso.name="Torso";
 for(const name of ["Grip","GripSocketR","Outfit_armor"]){const prop=new T.Group();prop.name=name;root.add(prop);}
 for(const [label,x] of [["L",-.255],["R",.255]]){
  const arm=new T.Group();arm.name="Arm"+label;arm.position.set(x,1.43,0);torso.add(arm);
  const elbow=new T.Group();elbow.name=(scripture?"Forearm":"Elbow")+label;elbow.position.y=-.30;arm.add(elbow);
  const wrist=new T.Group();wrist.name=(scripture?"Hand":"Wrist")+label;wrist.position.y=-.27;elbow.add(wrist);
 }
 return root;
}
test("both rig families hold the same rope from either side and reset cleanly",()=>{
 for(const scripture of [false,true])for(const side of [0,1]){
  const root=rig(scripture),pose=createTugGripPose(root,side),dir=side===0?1:-1;
  assert.equal(root.getObjectByName("Grip").visible,false);
  assert.equal(root.getObjectByName("GripSocketR").visible,false);
  assert.equal(root.getObjectByName("Outfit_armor").visible,true);
  pose.reset();pose.apply();root.updateMatrixWorld(true);
  for(const label of ["L","R"]){
   const sign=label==="L"?-1:1,near=sign===dir;
   const wrist=root.getObjectByName((scripture?"Hand":"Wrist")+label);
   const p=wrist.getWorldPosition(new T.Vector3());
   const expected=new T.Vector3(dir*(near?.29:.10),1.22+(near?-.025:.035),.23);
   assert.ok(p.distanceTo(expected)<.002, label+" reaches the rope");
  }
  pose.reset();
  assert.ok(root.getObjectByName("ArmL").quaternion.angleTo(new T.Quaternion())<1e-6);
 }
});
