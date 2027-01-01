import * as THREE from "three";

// Pose both existing arm chains onto the same rope line. No model assets or
// other animation clips are changed. The regular pose is restored on unmount.
export function createTugGripPose(root:THREE.Object3D,side:0|1) {
  // Signature props occupy a hand socket. Hide them only in this local rig
  // so both hands are free to grip the rope, without changing owned gear.
  for(const name of ["Grip","GripSocketR"]){
    const prop=root.getObjectByName(name);
    if(prop)prop.visible=false;
  }
  const chains=(["L","R"] as const).map(label=>{
    const arm=root.getObjectByName("Arm"+label);
    const elbow=root.getObjectByName("Elbow"+label)||root.getObjectByName("Forearm"+label);
    const wrist=root.getObjectByName("Wrist"+label)||root.getObjectByName("Hand"+label);
    if(!arm||!elbow||!wrist)return null;
    const fingers=Array.from({length:4},(_,i)=>({
      finger:root.getObjectByName("Finger"+label+i),knuckle:root.getObjectByName("Knuckle"+label+i)
    }));
    return {label,arm,elbow,wrist,fingers,rest:[arm.quaternion.clone(),elbow.quaternion.clone(),wrist.quaternion.clone()]};
  }).filter((c):c is NonNullable<typeof c>=>!!c);
  const world=(o:THREE.Object3D)=>o.getWorldPosition(new THREE.Vector3());
  const setWorld=(o:THREE.Object3D,q:THREE.Quaternion)=>{
    const parent=o.parent?.getWorldQuaternion(new THREE.Quaternion())??new THREE.Quaternion();
    o.quaternion.copy(parent.invert().multiply(q));
    o.updateWorldMatrix(false,true);
  };
  const rotateToward=(o:THREE.Object3D,from:THREE.Vector3,to:THREE.Vector3)=>{
    if(from.lengthSq()<1e-8||to.lengthSq()<1e-8)return;
    const delta=new THREE.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
    setWorld(o,delta.multiply(o.getWorldQuaternion(new THREE.Quaternion())));
  };
  return {
    reset(){for(const c of chains)[c.arm,c.elbow,c.wrist].forEach((o,i)=>o.quaternion.copy(c.rest[i]));},
    apply(){
      root.updateWorldMatrix(true,true);
      const rootQ=root.getWorldQuaternion(new THREE.Quaternion());
      // Blaze grips toward screen-right; Tide grips toward screen-left.
      const dir=side===0?1:-1;
      for(const c of chains){
        const sign=c.label==="L"?-1:1,near=sign===dir;
        // Hands wrap across the front of the body, just above the rope below
        // the waist. The fingertips curl down onto the rope at hip level.
        const target=root.localToWorld(new THREE.Vector3(dir*(near?.22:-.10),1.03+(near?0:.03),.19));
        const shoulder=world(c.arm),elbow=world(c.elbow),wrist=world(c.wrist);
        const l1=shoulder.distanceTo(elbow),l2=elbow.distanceTo(wrist);
        if(l1<.001||l2<.001)continue;
        const axis=target.clone().sub(shoulder),distance=axis.length();
        if(distance<.001)continue;
        axis.normalize();
        const d=THREE.MathUtils.clamp(distance,Math.abs(l1-l2)+.001,l1+l2-.001);
        const along=(l1*l1-l2*l2+d*d)/(2*d);
        const height=Math.sqrt(Math.max(0,l1*l1-along*along));
        const pole=new THREE.Vector3(sign*.65,-.8,.45).applyQuaternion(rootQ);
        pole.addScaledVector(axis,-pole.dot(axis)).normalize();
        const elbowDir=axis.clone().multiplyScalar(along).addScaledVector(pole,height);
        rotateToward(c.arm,elbow.clone().sub(shoulder),elbowDir);
        const nextElbow=world(c.elbow),nextWrist=world(c.wrist);
        rotateToward(c.elbow,nextWrist.sub(nextElbow),target.clone().sub(nextElbow));
        // Palms face the viewer, with curled fingers closing over the rope.
        setWorld(c.wrist,rootQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,dir*.12))));
        for(const {finger,knuckle} of c.fingers){
          if(finger)finger.rotation.x=-1.08;
          if(knuckle)knuckle.rotation.x=-1.37;
        }
      }
    }
  };
}
