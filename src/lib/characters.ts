// Shared character avatar lists. The same allowed values are checked by the Supabase join_game function.

export const CHARACTER_IDS = ["fox", "panda", "dino", "robot", "cat", "penguin", "frog", "astronaut"] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export const CHARACTER_COLORS = [
  { id: "red", hex: "#ff5d5d", label: "Red" },
  { id: "orange", hex: "#ff9f43", label: "Orange" },
  { id: "yellow", hex: "#ffd84d", label: "Yellow" },
  { id: "green", hex: "#4fd06a", label: "Green" },
  { id: "teal", hex: "#2ec4b6", label: "Teal" },
  { id: "blue", hex: "#4f8cff", label: "Blue" },
  { id: "purple", hex: "#9b6bff", label: "Purple" },
  { id: "pink", hex: "#ff7eb6", label: "Pink" },
] as const;
export type CharacterColorId = (typeof CHARACTER_COLORS)[number]["id"];

export const CHARACTER_ITEMS = [
  { id: "none", label: "None" },
  { id: "hat", label: "Hat" },
  { id: "glasses", label: "Glasses" },
  { id: "crown", label: "Crown" },
] as const;
export type CharacterItemId = (typeof CHARACTER_ITEMS)[number]["id"];

export const CHARACTERS: { id: CharacterId; name: string; defaultColor: CharacterColorId }[] = [
  { id: "fox", name: "Fox", defaultColor: "orange" },
  { id: "panda", name: "Panda", defaultColor: "pink" },
  { id: "dino", name: "Dino", defaultColor: "red" },
  { id: "robot", name: "Robot", defaultColor: "blue" },
  { id: "cat", name: "Cat", defaultColor: "purple" },
  { id: "penguin", name: "Penguin", defaultColor: "teal" },
  { id: "frog", name: "Frog", defaultColor: "green" },
  { id: "astronaut", name: "Astronaut", defaultColor: "yellow" },
];

export type CharacterLook = {
  characterId: CharacterId;
  color: CharacterColorId;
  item: CharacterItemId;
};

export const DEFAULT_LOOK: CharacterLook = { characterId: "fox", color: "orange", item: "none" };

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === "string" && (CHARACTER_IDS as readonly string[]).includes(value);
}

export function isCharacterColor(value: unknown): value is CharacterColorId {
  return typeof value === "string" && CHARACTER_COLORS.some((c) => c.id === value);
}

export function isCharacterItem(value: unknown): value is CharacterItemId {
  return typeof value === "string" && CHARACTER_ITEMS.some((i) => i.id === value);
}

export function colorHex(id: CharacterColorId): string {
  return CHARACTER_COLORS.find((c) => c.id === id)?.hex ?? "#ff9f43";
}

export function colorLabel(id: CharacterColorId): string {
  return CHARACTER_COLORS.find((c) => c.id === id)?.label ?? "Orange";
}

export function itemLabel(id: CharacterItemId): string {
  return CHARACTER_ITEMS.find((i) => i.id === id)?.label ?? "None";
}

export function characterName(id: CharacterId): string {
  return CHARACTERS.find((c) => c.id === id)?.name ?? "Fox";
}

export function characterDefaultColor(id: CharacterId): CharacterColorId {
  return CHARACTERS.find((c) => c.id === id)?.defaultColor ?? "orange";
}

export function characterModelUrl(id: CharacterId): string {
  return `/characters/${id}.glb?v=2`;
}
