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
    body = new THREE.MeshStandardMateria–)ŞrX©¥çxã¾¦¢·œ…ªÚr×«²·šuø¥zÂâë(½êöÓM…ªÚr×«±ªŞrX©¥çm…ç%Š™š®G«ŠÉè¶–«¶‡í…çâ•