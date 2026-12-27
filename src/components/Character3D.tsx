"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { characterModelUrl, type CharacterId } from "@/lib/characters";

import { prepare, dress } from "./heroRig";
function CharacterRig({
  characterId,
  voice,
  color,
  face,
  rewards,
  hair,
  outfit,
  item,
  clip,
  loop,
  turn,
  onReady,
  podiumFrame=false,
  onFit,
}: {
  characterId: string;
  voice?: React.RefObject<(() => number) | null>;
  color: string;
  face?: string;
  rewards?: string;
  hair?: string;
  outfit?: string;
  item: string;
  clip: string;
  loop: boolean;
  turn: boolean;
  onReady?: (id: CharacterId) => void;
  podiumFrame?:boolean|number;
  onFit?:(metrics:string)=>void;
}) {
  const gltf = useGLTF(characterModelUrl(characterId as CharacterId));
  const pivot = useRef<THREE.Group>(null);
  const frame=useRef<THREE.Group>(null);
  const framed=useRef(false);
  const fitScratch=useMemo(()=>({bounds:new THREE.Box3(),box:new THREE.Box3(),inverse:new THREE.Matrix4(),matrix:new THREE.Matrix4(),span:new THREE.Vector3(),center:new THREE.Vector3()}),[]);
  const prepared = useMemo(() => prepare(gltf), [gltf]);
  const { actions } = useAnimations(gltf.animations, pivot);

  const eyes = useMemo(() => prepared.root.getObjectByName("Eyes"), [prepared]);
  const lips = useMemo(
    () => prepared.root.getObjectByName("Voice"),
    [prepared],
  );
  const smile = useMemo(
    () => prepared.root.getObjectByName("Smile"),
    [prepared],
  );
  useEffect(
    () => () => prepared.materials.forEach((m) => m.dispose()),
    [prepared],
  );
  const reduced = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  // Uniform podium-only orthographic frame: normalize each live animation
  // pose, not a one-time rest pose or a different camera per rank. This
  // removes zoom drift and pins the actual lowest visible mesh to the floor.
  // Transform cached geometry boxes into the holder's LOCAL coordinates so
  // the previous frame's scale/translation cannot compound.
  function fitPodium(){
    const holder=frame.current;if(!holder)return;
    const {bounds,box,inverse,matrix,span,center}=fitScratch;
    holder.updateWorldMatrix(true,true);
    inverse.copy(holder.matrixWorld).invert();bounds.makeEmpty();
    prepared.root.traverseVisible(obj=>{
      if(!(obj instanceof THREE.Mesh)||!obj.geometry)return;
      const mats=Array.isArray(obj.material)?obj.material:[obj.material];
      if(!mats.some(m=>m.visible&&(!m.transparent||m.opacity>.06)))return;
      let source:THREE.Box3|null=obj.geometry.boundingBox;
      if(obj instanceof THREE.SkinnedMesh){obj.computeBoundingBox();source=obj.boundingBox;}
      else if(!source){obj.geometry.computeBoundingBox();source=obj.geometry.boundingBox;}
      if(!source)return;
      matrix.multiplyMatrices(inverse,obj.matrixWorld);
      box.copy(source).applyMatrix4(matrix);bounds.union(box);
    });
    if(bounds.isEmpty())return;
    bounds.getSize(span);bounds.getCenter(center);
    // Same intended silhouette height for every rank and clip. A very wide
    // accessory may consume side clearance; never clip or distort it.
    const scale=Math.min(2.70/Math.max(.01,span.y),2.88/Math.max(.01,span.x));
    const floor=-1.43;
    holder.scale.setScalar(scale);
    holder.position.set(-center.x*scale,floor-bounds.min.y*scale,-center.z*scale);
    if(!framed.current){
      framed.current=true;
      onFit?.(JSON.stringify({width:span.x*scale/3,height:span.y*scale/3,bottom:(floor+1.5)/3,top:(floor+span.y*scale+1.5)/3,left:(3-span.x*scale)/6,right:(3+span.x*scale)/6}));
    }
  }

  useLayoutEffect(() => {
    dress(
      prepared,
      { characterId, face, rewards, hair, color, item, outfit },
      clip,
    );
    // Set the first pose before the canvas is shown. Animation frames are
    // fitted below after the mixer updates; no off-screen GPU reads.
    if(podiumFrame)fitPodium();
  }, [podiumFrame,prepared, characterId, face, rewards, color, item, hair, outfit, clip]);

  useEffect(() => {
    const name = clip && actions[clip] ? clip : "Idle";
    const action = actions[name];
    if (!action) return;
    action.reset();
    if (loop) action.setLoop(THREE.LoopRepeat, Infinity);
    else action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = !loop;
    action.fadeIn(0.16).play();
    action.paused = reduced;
    return () => {
      action.fadeOut(0.16);
    };
  }, [actions, clip, loop, reduced]);

  useEffect(() => {
    if (onReady) onReady(characterId as CharacterId);
  }, [characterId, onReady]);

  useFrame(({ clock, pointer }, delta) => {
    if (lips && smile) {
      const amount = reduced || !smile.parent?.visible ? 0 : (voice?.current?.() ?? 0);
      lips.scale.y = THREE.MathUtils.damp(lips.scale.y, amount, 30, delta);
      lips.visible = amount > 0 && lips.scale.y > 0.1;
      smile.visible = !lips.visible;
    }
    if(podiumFrame)fitPodium();
    if (reduced || !pivot.current) return;
    const t = clock.elapsedTime;
    if (eyes)
      eyes.scale.y = THREE.MathUtils.clamp(
        Math.abs((t % 3.6) - 3.4) * 12,
        0.06,
        1,
      );
    if (turn) {
      const target = 0.17 * Math.sin(t * 1.3) + pointer.x * 0.64;
      pivot.current.rotation.y = THREE.MathUtils.damp(
        pivot.current.rotation.y,
        target,
        7,
        delta,
      );
    }
  });

  return (
    <group ref={frame}>
      <group ref={pivot}>
        <primitive object={prepared.root} />
      </group>
    </group>
  );
}

function CameraSetup({
  distance,
  close,
  podiumFrame,
}: {
  distance: number;
  close: boolean;
  podiumFrame:boolean|number;
}) {
  const camera = useThree((state) => state.camera);
  const aspect = useThree(
    (state) => state.size.width / Math.max(state.size.height, 1),
  );
  const target = close
    ? Math.max(2.12, 1.75 / aspect)
    : Math.max(distance, 4.08 / aspect);
  const height = close ? 1.925 : podiumFrame ? 1.31 : distance > 5.2 ? 1.43 : 1.237;
  const first = useRef(true);
  const motion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  useLayoutEffect(()=>{
    if(podiumFrame&&camera instanceof THREE.OrthographicCamera){
      camera.left=-1.5;camera.right=1.5;camera.top=1.5;camera.bottom=-1.5;
      camera.zoom=1;camera.position.set(0,0,6);camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }
  },[camera,podiumFrame,aspect]);
  useFrame((_, delta) => {
    if(podiumFrame){
      // R3F can update an orthographic camera on canvas resize. Restore the
      // same 3×3 world frame if that happens, independent of rank or movement.
      if(camera instanceof THREE.OrthographicCamera&&(camera.left!==-1.5||camera.right!==1.5||camera.top!==1.5||camera.bottom!==-1.5)){
        camera.left=-1.5;camera.right=1.5;camera.top=1.5;camera.bottom=-1.5;camera.zoom=1;camera.updateProjectionMatrix();
      }
      return;
    }
    const snap = first.current || motion.matches;
    first.current = false;
    camera.position.y = snap
      ? height
      : THREE.MathUtils.damp(camera.position.y, height, 12, delta);
    camera.position.z = snap
      ? target
      : THREE.MathUtils.damp(camera.position.z, target, 12, delta);
  });
  return null;
}
export default function Character3D({
  characterId,
  voice,
  color,
  face,
  rewards,
  hair,
  outfit,
  item,
  clip = "Idle",
  loop = true,
  turn = false,
  size,
  close = false,
  fill = false,
  podiumFrame = false,
  onReady,
}: {
  characterId: string;
  voice?: React.RefObject<(() => number) | null>;
  color?: string;
  face?: string;
  rewards?: string;
  hair?: string;
  outfit?: string;
  item?: string;
  clip?: string;
  loop?: boolean;
  turn?: boolean;
  size?: number;
  close?: boolean;
  fill?: boolean;
  podiumFrame?: boolean|number;
  onReady?: (id: CharacterId) => void;
}) {
  const [fitMetrics,setFitMetrics]=useState<string>();
  const onFit=useCallback((metrics:string)=>setFitMetrics(metrics),[]);
  const containerStyle: React.CSSProperties = fill
    ? { width: "100%", height: "100%" }
    : { width: size ?? 48, height: size ?? 48 };

  return (
    <div style={containerStyle} className="relative" data-podium-fit={podiumFrame?fitMetrics:undefined}>
      <Canvas
        orthographic={!!podiumFrame}
        camera={podiumFrame?{near:.1,far:30,position:[0,0,6],zoom:1}:{
          fov: 32,
          near: 0.1,
          far: 30,
          position: [0, 1.237, 4.95],
          rotation: [0, 0, 0],
        }}
        dpr={[1, 1.65]}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping;
        }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
      >
        <CameraSetup
          close={close && clip === "Idle"}
          podiumFrame={podiumFrame}
          distance={clip === "Idle" ? 4.95 : clip === "Backflip" ? 6.5 : 5.95}
        />
        <hemisphereLight args={["#fff5ef", "#af9fd4", 1.55]} />
        <directionalLight position={[-3, 4, 5]} intensity={1.85} />
        <directionalLight
          position={[3, 2, -3]}
          intensity={3.7}
          color="#a9b8ff"
        />
        <Suspense fallback={null}>
          <CharacterRig
            key={characterId}
            characterId={characterId}
            voice={voice}
            color={color ?? "orange"}
            face={face}
            rewards={rewards}
            hair={hair}
            outfit={outfit}
            item={item ?? "none"}
            clip={clip}
            loop={loop}
            turn={turn}
            onReady={onReady}
            podiumFrame={podiumFrame}
            onFit={onFit}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
