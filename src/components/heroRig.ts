import * as THREE from "three";
import {
  colorHex,
  type CharacterId,
  type CharacterColorId,
} from "@/lib/characters";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { faceCode, faceNodes } from "@/lib/faces";
// A small, tileable twill. Tiny leaderboard avatars use the atlas' vertex
// colors instead of sampling the material and its thread relief.
function fabric() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const index = 4 * (64 * y + x);
      const over = (x + y) % 8 < 4;
      const thread = over ? x : y;
      const value =
        216 +
        Math.round(13 * Math.cos((thread * Math.PI) / 2)) +
        (over ? 21 : 0);
      pixels.set([value, value, value, 255], index);
    }
  const map = new THREE.DataTexture(pixels, 64, 64);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
const weave = fabric();
type Prepared = {
  root: THREE.Group;
  body?: THREE.MeshPhongMaterial;
  fabric?: THREE.MeshPhongMaterial;
  items: Record<string, THREE.Object3D>;
  materials: THREE.MeshPhongMaterial[];
};
function surface(src: THREE.MeshStandardMaterial, compact: boolean) {
  const key = src.name;
  const metal = key === "ItemGold" || key === "Brass",
    silk = ["Hair", "Strand"].includes(key);
  const fabric =
    !compact &&
    [
      "Body",
      "Sash",
      "Jacket",
      "ScriptureFabric",
      "ScriptureTrim",
      "Linen",
    ].includes(key);
  const glass = ["Lens", "Jewel", "SeaGlass", "Iris", "Aurora"].includes(key);
  return new THREE.MeshPhongMaterial({
    name: key,
    color: src.color,
    side: src.side,
    vertexColors: key === "Complexion" || key === "Jewel",
    transparent: src.transparent,
    opacity: src.opacity,
    depthWrite: !src.transparent,
    specular: metal ? 0xffdb95 : glass ? 0xa4d8ff : silk ? 0x504660 : 0x18111a,
    shininess: metal ? 32 : glass ? 58 : silk ? 27 : 14,
    emissive: key === "Sparkle" ? 0xc1dfff : metal ? 0x442300 : 0x000000,
    map: fabric ? weave : null,
    bumpMap: fabric ? weave : null,
    bumpScale: 0.0015,
  });
}
export function prepare(
  gltf: { scene: THREE.Group },
  compact = false,
): Prepared {
  const root = gltf.scene.clone(true);
  const palette = new Map<string, THREE.MeshPhongMaterial>();
  const items: Record<string, THREE.Object3D> = {};
  root.traverse((obj) => {
    if (
      /^(Reward|Item|Hair|Outfit|Mood|Face|Eye|Iris|Brow|Nose|Mouth)_/.test(
        obj.name,
      )
    )
      items[obj.name] = obj;
    if (!(obj instanceof THREE.Mesh)) return;
    const src = obj.material as THREE.MeshStandardMaterial;
    const key = src.name || src.uuid;
    if (!palette.has(key)) palette.set(key, surface(src, compact));
    obj.material = palette.get(key)!;
  });
  return {
    root,
    body: palette.get("Body"),
    fabric: palette.get("ScriptureFabric"),
    items,
    materials: [...palette.values()],
  };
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
  if (!scripture) prepared.body?.color.set(colorHex(color as CharacterColorId));
  if (scripture) {
    prepared.fabric?.color.set(
      color === scripture.defaultColor
        ? scripture.cloth
        : colorHex(color as CharacterColorId),
    );
    rewards = undefined;
    if (!["short", "tails", "buns", "spikes"].includes(hair ?? ""))
      hair = undefined;
    if (!["armor", "scarf", "suit"].includes(outfit ?? "")) outfit = undefined;
    if (!["hat", "glasses", "crown"].includes(item)) item = "none";
    const signature = prepared.root.getObjectByName("ScriptureHair");
    if (signature) signature.visible = !hair;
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
