"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback, useSyncExternalStore } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { characterModelUrl, type CharacterId } from "@/lib/characters";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { scriptureBlinkScale } from "@/lib/heroBlink";

import { prepare, dress } from "./heroRig";
const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(listener: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
function readMotion() { return window.matchMedia(motionQuery).matches; }
const serverMotion = () => true;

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
  const render=useThree(state=>state.gl),scene=useThree(state=>state.scene),camera=useThree(state=>state.camera) as THREE.PerspectiveCamera;
  const framed=useRef(false);
  const prepared = useMemo(() => prepare(gltf), [gltf]);
  const { actions } = useAnimations(gltf.animations, pivot);

  const eyes = useMemo(() => prepared.root.getObjectByName("Eyes"), [prepared]);
  const openEyeScale = useMemo(() => eyes?.scale.y ?? 1, [eyes]);
  const scripture = !!scriptureHero(characterId);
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
  const reduced = useSyncExternalStore(subscribeMotion, readMotion, serverMotion);

  useLayoutEffect(() => {
    dress(
      prepared,
      { characterId, face, rewards, hair, color, item, outfit },
      clip,
    );
    // Podium-only visible-mesh bounds; normalize the actual character,
    // not just its canvas. Hidden costume alternatives are excluded.
    if(podiumFrame&&frame.current&&!framed.current){
      const holder=frame.current;holder.updateWorldMatrix(true,true);
      const bounds=new THREE.Box3();const scratch=new THREE.Box3();
      prepared.root.traverseVisible(obj=>{if(obj instanceof THREE.Mesh){
        if(!obj.geometry.boundingBox)obj.geometry.computeBoundingBox();
        if(obj.geometry.boundingBox){scratch.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);bounds.union(scratch);}
      }});
      if(!bounds.isEmpty()){
        const span=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
        // All ranks use a single lens and painted height. Only the steps differ.
        const scale=Math.min(2.18/Math.max(.01,span.y),2.2/Math.max(.01,span.x),2.1);
        holder.scale.setScalar(scale);holder.position.set(-center.x*scale,.12-bounds.min.y*scale,-center.z*scale);
        // Geometry bounds do not always match the painted silhouette (costumes,
        // animated rigs, transparent materials). Measure it once, offscreen,
        // before marking this 3D avatar ready. Never make this a frame loop.
        const target=new THREE.WebGLRenderTarget(128,128,{depthBuffer:true,stencilBuffer:false});
        const previousTarget=render.getRenderTarget(),clear=render.getClearColor(new THREE.Color()).clone(),alpha=render.getClearAlpha();
        const pixels=new Uint8Array(128*128*4);
        const distance=4.95;
        const sample=()=>{
          holder.updateWorldMatrix(true,true);camera.updateMatrixWorld(true);
          render.setRenderTarget(target);render.setClearColor(0,0);render.clear(true,true,true);render.render(scene,camera);
          render.readRenderTargetPixels(target,0,0,128,128,pixels);
          let x0=128,x1=-1,y0=128,y1=-1;
          for(let y=0;y<128;y++)for(let x=0;x<128;x++)if(pixels[(y*128+x)*4+3]>24){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
          return x1>=x0&&y1>=y0?{x0,x1,y0,y1,w:x1-x0+1,h:y1-y0+1}:null;
        };
        try{
          camera.position.set(0,1.31,distance);camera.updateProjectionMatrix();
          const initial=sample();
          if(initial){
            const magnify=Math.max(.65,Math.min(2.8,100/initial.h,110/initial.w));
            const worldPerPixel=2*distance*Math.tan(camera.fov*Math.PI/360)/128;
            const oldX=((initial.x0+initial.x1)/2-63.5)*worldPerPixel;
            const oldY=1.31+((initial.y0+initial.y1)/2-63.5)*worldPerPixel;
            const goalY=1.31+(12+initial.h*magnify/2-63.5)*worldPerPixel;
            holder.position.x=-(oldX-holder.position.x)*magnify;
            holder.position.y=goalY-(oldY-holder.position.y)*magnify;
            holder.scale.multiplyScalar(magnify);
            // Recenter via measured screen coordinates after resizing; reserve
            // top and side clearance and keep feet close to their podium step.
            let painted=sample();
            if(painted){
              holder.position.x+=(63.5-(painted.x0+painted.x1)/2)*worldPerPixel;
              holder.position.y+=(12-painted.y0)*worldPerPixel;
              painted=sample();
              if(painted)onFit?.(JSON.stringify({width:painted.w/128,height:painted.h/128,bottom:painted.y0/128,top:painted.y1/128,left:painted.x0/128,right:painted.x1/128}));
            }
          }
        }catch{/* no GPU/readback: retain conservative geometry framing */}
        finally{render.setRenderTarget(previousTarget);render.setClearColor(clear,alpha);target.dispose();}
        framed.current=true;
      }
    }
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
    if (reduced || !pivot.current) {
      if (eyes) eyes.scale.y = openEyeScale;
      return;
    }
    const t = clock.elapsedTime;
    if (eyes) {
      const blink = scripture
        ? scriptureBlinkScale(t * 1000, characterId)
        : THREE.MathUtils.clamp(Math.abs((t % 3.6) - 3.4) * 12, 0.06, 1);
      eyes.scale.y = openEyeScale * blink;
    }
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
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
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
  useFrame((_, delta) => {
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
        camera={{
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
          distance={podiumFrame && clip!=="Backflip" ? 4.95 : clip === "Idle" ? 4.95 : clip === "Backflip" ? 6.5 : 5.95}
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
