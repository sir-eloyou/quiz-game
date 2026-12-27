"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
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
}) {
  const gltf = useGLTF(characterModelUrl(characterId as CharacterId));
  const pivot = useRef<THREE.Group>(null);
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

  useLayoutEffect(() => {
    dress(
      prepared,
      { characterId, face, rewards, hair, color, item, outfit },
      clip,
    );
  }, [prepared, characterId, face, rewards, color, item, hair, outfit, clip]);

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
    <group ref={pivot}>
      <primitive object={prepared.root} />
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
  podiumFrame:boolean;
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
  podiumFrame?: boolean;
  onReady?: (id: CharacterId) => void;
}) {
  const containerStyle: React.CSSProperties = fill
    ? { width: "100%", height: "100%" }
    : { width: size ?? 48, height: size ?? 48 };

  return (
    <div style={containerStyle} className="relative">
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
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
