import * as THREE from "three";
import {
  colorHex,
  type CharacterId,
  type CharacterColorId,
} from "@/lib/characters";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { faceCode, faceNodes } from "@/lib/faces";
// Three light bands and a dark silhouette keep the small avatars readable.
const bands = new THREE.DataTexture(
  new Uint8Array([14, 114, 248]),
  3,
  1,
  THREE.RedFormat,
);
bands.needsUpdate = true;
const contour = new THREE.MeshBasicMaterial({
  color: 0x160f27,
  side: THREE.BackSide,
});
type Prepared = {
  root: THREE.Group;
  body: THREE.MeshToonMaterial;
  fabric?: THREE.MeshToonMaterial;
  items: Record<string, THREE.Object3D>;
};

export function prepare(gltf: { scene: THREE.Group }): Prepared {
  const root = gltf.scene.clone(true);
  const materials = new Map<string, THREE.MeshToonMaterial>();
  let body: THREE.MeshToonMaterial | null = null;
  let fabric: THREE.MeshToonMaterial | undefined;
  const items: Record<string, THREE.Object3D> = {};

  const outlines: [THREE.Mesh, THREE.Mesh][] = [];
  root.traverse((obj) => {
    if (
      /^(Reward|Item|Hair|Outfit|Mood|Face|Eye|Iris|Brow|Nose|Mouth)_/.test(
        obj.name,
      )
    ) {
      items[obj.name] = obj;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    const key = src.name || src.uuid;
    let copy = materials.get(key);
    if (!copy) {
      copy = new THREE.MeshToonMaterial({
        name: key,
        color: src.color,
        gradientMap: bands,
        side: src.side,
      });
      materials.set(key, copy);
      if (key === "Body") body = copy;
      if (key === "ScriptureFabric") fabric = copy;
    }
    mesh.material = copy;
    if (["Hair", "Jacket", "Body", "Sash", "Accent", "Skin"].includes(key)) {
      const line = new THREE.Mesh(mesh.geometry, contour);
      line.scale.setScalar(key === "Skin" ? 1.021 : 1.037);
      outlines.push([mesh, line]);
    }
  });

  for (const [mesh, line] of outlines) mesh.add(line);
  if (!body) {
    body = new THREE.MeshToonMaterial({
      name: "Body",
      color: "#ff9f43",
      gradientMap: bands,
    });
  }
  return { root, body, fabric, items };
}

export function dress(
  prepared: Prepared,
  {
    characterId,
    face,
    rewards,
    hair,
    color,
    item,
    outfit,
  }: {
    characterId: string;
    face?: string;
    rewards?: string;
    hair?: string;
    color: string;
    item: string;
    outfit?: string;
  },
  clip: string,
) {
  const scripture = scriptureHero(characterId);
  if (!scripture) prepared.body.color.set(colorHex(color as CharacterColorId));
  if (scripture) {
    prepared.fabric?.color.set(color===scripture.defaultColor ? scripture.cloth : colorHex(color as CharacterColorId));
    rewards=undefined;
    if(!["short","tails","buns","spikes"].includes(hair??"")) hair=undefined;
    if(!["armor","scarf","suit"].includes(outfit??"")) outfit=undefined;
    if(!["hat","glasses","crown"].includes(item)) item="none";
    const signature=prepared.root.getObjectByName("ScriptureHair");
    if(signature) signature.visible=!hair;
  }
  const mood =
    clip === "Sad"
      ? "sad"
      : ["Cheer", "Win", "Dance", "Top move"].includes(clip)
        ? "happy"
        : "normal";
  const chosen = [
    ...(rewards || "").split(",").map((code) => "Reward_" + code),
    ...faceNodes(characterId as CharacterId, face),
    `Hair_${hair}`,
    `Outfit_${outfit}`,
    `Item_${item}`,
    `Mood_${mood}`,
  ];
  for (const key of Object.keys(prepared.items)) {
    const node = prepared.items[key];
    if (node) node.visible = chosen.includes(key);
  }

  const eye = Number(faceCode(characterId as CharacterId, face)[1]);
  const iris =
    prepared.items["Iris_" + faceCode(characterId as CharacterId, face)[2]];
  if (iris) iris.scale.y = [0.92, 1.23, 0.66, 0.66, 0.98][eye];
}

