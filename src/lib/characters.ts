// Preserve original identifiers and first eight starter heroes.
import { SCRIPTURE_HEROES, SCRIPTURE_MASTERY_HEROES, scriptureHero, type HeroCategory } from "./scriptureHeroes";

export const CHARACTER_IDS = [
  "fox",
  "panda",
  "dino",
  "robot",
  "cat",
  "penguin",
  "frog",
  "astronaut",
  "bunny",
  "bear",
  "bee",
  "mouse",
  "dragon",
  "deer",
  "shark",
  "owl",
  "lotus",
  "comet",
  "frost",
  "sun",
  "scripture-nephi",
  "scripture-lehi",
  "scripture-sariah",
  "scripture-king-benjamin",
  "scripture-ammon",
  "scripture-helaman",
  "scripture-captain-moroni",
  "scripture-moroni",
  "ot-deborah",
  "ot-ruth",
  "ot-esther",
  "ot-hannah",
  "ot-abigail",
  "ot-miriam",
  "ot-moses",
  "ot-joshua",
  "ot-samuel",
  "ot-david",
  "ot-joseph",
  "ot-daniel",
  "nt-mary-magdalene",
  "nt-martha",
  "nt-lydia",
  "nt-priscilla",
  "nt-phoebe",
  "nt-tabitha",
  "nt-peter",
  "nt-paul",
  "nt-john",
  "nt-matthew",
  "nt-timothy",
  "nt-barnabas",
  "mastery-esther-courage",
  "mastery-moses-covenant",
  "mastery-paul-witness",
] as const;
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
  { id: "halo", label: "Halo" },
  { id: "phones", label: "Headset" },
] as const;
export type CharacterItemId = (typeof CHARACTER_ITEMS)[number]["id"];

export const CHARACTERS: {
  id: CharacterId;
  name: string;
  defaultColor: CharacterColorId;
}[] = [
  { id: "fox", name: "Fox", defaultColor: "orange" },
  { id: "panda", name: "Panda", defaultColor: "pink" },
  { id: "dino", name: "Dino", defaultColor: "red" },
  { id: "robot", name: "Robot", defaultColor: "blue" },
  { id: "cat", name: "Cat", defaultColor: "purple" },
  { id: "penguin", name: "Penguin", defaultColor: "teal" },
  { id: "frog", name: "Frog", defaultColor: "green" },
  { id: "astronaut", name: "Astronaut", defaultColor: "yellow" },
  { id: "bunny", name: "Bunny", defaultColor: "pink" },
  { id: "bear", name: "Bear", defaultColor: "orange" },
  { id: "bee", name: "Bee", defaultColor: "yellow" },
  { id: "mouse", name: "Mouse", defaultColor: "blue" },
  { id: "dragon", name: "Dragon", defaultColor: "red" },
  { id: "deer", name: "Deer", defaultColor: "green" },
  { id: "shark", name: "Shark", defaultColor: "teal" },
  { id: "owl", name: "Owl", defaultColor: "purple" },
  { id: "lotus", name: "Lotus", defaultColor: "pink" },
  { id: "comet", name: "Comet", defaultColor: "orange" },
  { id: "frost", name: "Frost", defaultColor: "blue" },
  { id: "sun", name: "Sun", defaultColor: "yellow" },
  ...SCRIPTURE_HEROES.map(({ id, name, defaultColor }) => ({ id, name, defaultColor })),
];
// Public-only variant catalog is excluded from all existing class/solo/shop lists.
export const publicHeroCatalog=[...CHARACTERS,...SCRIPTURE_MASTERY_HEROES.map(({id,name,defaultColor})=>({id,name,defaultColor}))];
export const scriptureHeroes = CHARACTERS.filter((hero) => SCRIPTURE_HEROES.some((s) => s.id === hero.id));
// Preserve the original Classic starter/collectible entitlement rules alongside Scripture heroes.
export const starters = CHARACTERS.slice(0, 8);
export const freeHeroes = [...starters, ...scriptureHeroes];
export function characterCategory(id: CharacterId): HeroCategory { return scriptureHero(id)?.category??"Classic"; }
export function heroesForCategory(category: HeroCategory, freeOnly=false,publicVariants=false) { return (freeOnly ? freeHeroes : publicVariants?publicHeroCatalog:CHARACTERS).filter(c=>characterCategory(c.id)===category); }
export const heroCost = 30;
export const scriptureItems = [{id:"none",label:"None"},{id:"hat",label:"Woven headband"},{id:"glasses",label:"Shoulder brooch"},{id:"crown",label:"Belt charm"}] as const;
export const scriptureHairLabels={short:"Short",tails:"Braided",buns:"Buns",spikes:"Wavy"} as const;
export const scriptureOutfitLabels={hoodie:"Signature",armor:"Layered vest",scarf:"Woven wrap",suit:"Travel cape"} as const;
export const hairstyles = ["short", "tails", "buns", "spikes"] as const;
export const outfits = ["hoodie", "armor", "scarf", "suit"] as const;
export type CharacterLook = {
  /** Read-only server marker on an admitted personal classroom seat. */
  personalSnapshot?: boolean;
  face?: string;
  rewards?: string;
  characterId: CharacterId;
  color: CharacterColorId;
  hair?: (typeof hairstyles)[number];
  outfit?: (typeof outfits)[number];
  item: CharacterItemId;
};

export const DEFAULT_LOOK: CharacterLook = {
  characterId: "ot-deborah",
  color: "blue",
  item: "none",
};

export function isCharacterId(value: unknown): value is CharacterId {
  return (
    typeof value === "string" &&
    (CHARACTER_IDS as readonly string[]).includes(value)
  );
}

export function isCharacterColor(value: unknown): value is CharacterColorId {
  return (
    typeof value === "string" && CHARACTER_COLORS.some((c) => c.id === value)
  );
}

export function isCharacterItem(value: unknown): value is CharacterItemId {
  return (
    typeof value === "string" && CHARACTER_ITEMS.some((i) => i.id === value)
  );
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
  return publicHeroCatalog.find((c) => c.id === id)?.name ?? "Fox";
}

export function characterDefaultColor(id: CharacterId): CharacterColorId {
  return publicHeroCatalog.find((c) => c.id === id)?.defaultColor ?? "orange";
}

export function characterModelUrl(id: CharacterId): string {
  return `/characters/${id}.glb?v=${scriptureHero(id) ? 16 : 9}`;
}

