"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  characterModelUrl,
  type CharacterId,
  type CharacterItemId,
} from "@/lib/characters";

import { prepare, dress } from "./heroRig";
function CharacterRig({
  characterId,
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
    Object.values(actions).forEach((a) => a?.stop());
    const name = clip && actions[clip] ? clip : "Idle";
    const action = actions[name];
    if (!action) return;
    action.reset();
    if (loop) action.setLoop(THREE.LoopRepeat, Infinity);
    else action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = !loop;
    action.play();
    action.paused = reduced;
    return () => {
      action.stop();
    };
  }, [actions, clip, loop, reduced]);

  useEffect(() => {
    if (onReady) onReady(characterId as CharacterId);
  }, [characterId, onReady]);

  useFrame(({ clock, pointer }, delta) => {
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
}: {
  distance: number;
  close: boolean;
}) {
  const camera = useThree((state) => state.camera);
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const height = close ? 1.88 : 1.2;
    cam.position.set(0, height, close ? 2.12 : distance);
    cam.fov = 32;
    cam.near = 0.1;
    cam.far = 30;
    cam.lookAt(0, height, 0);
    cam.updateProjectionMatrix();
  }, [camera, distance, close]);
  return null;
}

export default function Character3D({
  characterId,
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
  onReady,
}: {
  characterId: string;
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
  onReady?: (id: CharacterId) => void;
}) {
  const containerStyle: React.CSSProperties = fill
    ? { width: "100%", height: "100%" }
    : { width: size ?? 48, height: size ?? 48 };

  return (
    <div style={containerStyle} className="relative">
      <Canvas
        dpr={[1, 1.5]}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping;
        }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
      >
        <CameraSetup
          close={close && clip === "Idle"}
          distance={clip === "Idle" ? 4.95 : clip === "Backflip" ? 6.5 : 5.95}
        />
        <ambientLight intensity={1.06} />
        <directionalLight position={[2.5, 5, 4]} intensity={2.15} />
        <directionalLight
          position={[-3, 2, -2]}
          intensity={0.6}
          color="#a9b8ff"
        />
        <Suspense fallback={null}>
          <CharacterRig
            key={characterId}
            characterId={characterId}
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
