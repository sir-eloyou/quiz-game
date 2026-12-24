"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  CHARACTER_IDS,
  characterModelUrl,
  colorHex,
  type CharacterId,
  type CharacterItemId,
  type CharacterLook,
} from "@/lib/characters";

// Load all 8 models once when the join screen opens, then reuse them from the cache.
for (const id of CHARACTER_IDS) {
  useGLTF.preload(characterModelUrl(id));
}

type Prepared = {
  root: THREE.Group;
  body: THREE.MeshStandardMaterial;
  items: Record<string, THREE.Object3D>;
};

// Clone one loaded model and give this instance its own materials so the body color can change.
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
  onReady,
}: {
  characterId: CharacterId;
  color: CharacterLook["color"];
  item: CharacterItemId;
  onReady: (id: CharacterId) => void;
}) {
  const gltf = useGLTF(characterModelUrl(characterId));
  const pivot = useRef<THREE.Group>(null);
  const prepared = useMemo(() => prepare(gltf), [gltf]);
  const { actions } = useAnimations(gltf.animations, pivot);

  useEffect(() => {
    prepared.body.color.set(colorHex(color));
    for (const key of ["Item_hat", "Item_glasses", "Item_crown"]) {
      const node = prepared.items[key];
      if (node) node.visible = key === `Item_${item}`;
    }
  }, [prepared, color, item]);

  useEffect(() => {
    const action = actions["Idle"];
    if (!action) return;
    action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    return () => {
      action.stop();
    };
  }, [actions]);

  useEffect(() => {
    onReady(characterId);
  }, [characterId, onReady]);

  // Slow turn so the character shows every side.
  useFrame((_, delta) => {
    if (pivot.current) pivot.current.rotation.y += Math.min(delta, 0.05) * 0.75;
  });

  return (
    <group ref={pivot}>
      <primitive key={characterId} object={prepared.root} />
    </group>
  );
}

// Place the camera explicitly so the whole character (with its item) fits the preview box.
function CameraSetup() {
  const camera = useThree((state) => state.camera);
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(0, 1.2, 4.9);
    cam.fov = 32;
    cam.near = 0.1;
    cam.far = 30;
    cam.lookAt(0, 1.2, 0);
    cam.updateProjectionMatrix();
  }, [camera]);
  return null;
}

export default function CharacterPreview3D({
  look,
  onReady,
}: {
  look: CharacterLook;
  onReady: (id: CharacterId) => void;
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
    >
      <CameraSetup />
      <ambientLight intensity={2.2} />
      <directionalLight position={[2.5, 5, 4]} intensity={2.4} />
      <directionalLight position={[-3, 2, -2]} intensity={1.1} color="#a9b8ff" />
      <Suspense fallback={null}>
        <CharacterRig characterId={look.characterId} color={look.color} item={look.item} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
