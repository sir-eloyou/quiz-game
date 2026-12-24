"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  CHARACTER_IDS,
  characterModelUrl,
  colorHex,
  type CharacterColorId,
  type CharacterId,
  type CharacterItemId,
} from "@/lib/characters";

// Load all 8 models once and reuse them from the cache.
for (const id of CHARACTER_IDS) {
  useGLTF.preload(characterModelUrl(id));
}

type Prepared = {
  root: THREE.Group;
  body: THREE.MeshStandardMaterial;
  items: Record<string, THREE.Object3D>;
};

function prepare(gltf: { scene: THREE.Group }): Prepared {
  const root = gltf.scene.clone(true);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  let body: THREE.MeshStandardMaterial | null = null;
  const items: Record<string, THREE.Object3D> = {};

  root.traverse((obj) => {
    if (obj.name === "Item_hat" || obj.name === "Item_glasses" || obj.name === "Item_crown") {
      items[obj.name] = obj;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    const key = src.name || src.uuid;
    let copy = materials.get(key);
    if (!copy) {
      copy = src.clone();
      materials.set(key, copy);
      if (key === "Body") body = copy;
    }
    mesh.material = copy;
  });

  if (!body) {
    body = new THREE.MeshStandardMaterial({ name: "Body", color: "#ff9f43", roughness: 0.78, flatShading: true });
  }
  return { root, body, items };
}

function CharacterRig({
  characterId,
  color,
  item,
  clip,
  loop,
  turn,
  onReady,
}: {
  characterId: string;
  color: string;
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

  useEffect(() => {
    prepared.body.color.set(colorHex(color as CharacterColorId));
    for (const key of ["Item_hat", "Item_glasses", "Item_crown"]) {
      const node = prepared.items[key];
      if (node) node.visible = key === `Item_${item}`;
    }
  }, [prepared, color, item]);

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
    return () => {
      action.stop();
    };
  }, [actions, clip, loop]);

  useEffect(() => {
    if (onReady) onReady(characterId as CharacterId);
  }, [characterId, onReady]);

  useFrame((_, delta) => {
    if (turn && pivot.current) pivot.current.rotation.y += Math.min(delta, 0.05) * 0.75;
  });

  return (
    <group ref={pivot}>
      <primitive object={prepared.root} />
    </group>
  );
}

function CameraSetup({ distance }: { distance: number }) {
  const camera = useThree((state) => state.camera);
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(0, 1.2, distance);
    cam.fov = 32;
    cam.near = 0.1;
    cam.far = 30;
    cam.lookAt(0, 1.2, 0);
    cam.updateProjectionMatrix();
  }, [camera, distance]);
  return null;
}

export default function Character3D({
  characterId,
  color,
  item,
  clip = "Idle",
  loop = true,
  turn = false,
  size,
  fill = false,
  onReady,
}: {
  characterId: string;
  color?: string;
  item?: string;
  clip?: string;
  loop?: boolean;
  turn?: boolean;
  size?: number;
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
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
      >
        <CameraSetup distance={4.9} />
        <ambientLight intensity={2.2} />
        <directionalLight position={[2.5, 5, 4]} intensity={2.4} />
        <directionalLight position={[-3, 2, -2]} intensity={1.1} color="#a9b8ff" />
        <Suspense fallback={null}>
          <CharacterRig
            characterId={characterId}
            color={color ?? "orange"}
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