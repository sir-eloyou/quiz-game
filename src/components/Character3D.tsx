"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  characterModelUrl,
  colorHex,
  type CharacterColorId,
  type CharacterId,
  type CharacterItemId,
} from "@/lib/characters";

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
    if (/^(Item|Hair|Outfit|Mood)_/.test(obj.name)) {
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
    body = new THREE.MeshStandardMaterial({
      name: "Body",
      color: "#ff9f43",
      roughness: 0.78,
      flatShading: true,
    });
  }
  return { root, body, items };
}

function CharacterRig({
  characterId,
  color,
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
    prepared.body.color.set(colorHex(color as CharacterColorId));
    const mood =
      clip === "Sad"
        ? "sad"
        : ["Cheer", "Win", "Dance", "Top move"].includes(clip)
          ? "happy"
          : "normal";
    const chosen = [
      `Hair_${hair}`,
      `Outfit_${outfit}`,
      `Item_${item}`,
      `Mood_${mood}`,
    ];
    for (const key of Object.keys(prepared.items)) {
      const node = prepared.items[key];
      if (node) node.visible = chosen.includes(key);
    }
  }, [prepared, color, item, hair, outfit, clip]);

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
  hair,
  outfit,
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
  hair?: string;
  outfit?: string;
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
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping;
        }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
      >
        <CameraSetup
          distance={clip === "Idle" ? 4.95 : clip === "Backflip" ? 6.5 : 5.95}
        />
        <ambientLight intensity={1.96} />
        <directionalLight position={[2.5, 5, 4]} intensity={1.68} />
        <directionalLight
          position={[-3, 2, -2]}
          intensity={1.1}
          color="#a9b8ff"
        />
        <Suspense fallback={null}>
          <CharacterRig
            key={characterId}
            characterId={characterId}
            color={color ?? "orange"}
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
