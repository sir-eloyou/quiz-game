import {characterDefaultColor, hairstyles, isCharacterColor, isCharacterId, isCharacterItem, outfits, type CharacterLook} from "./characters";

// Allow only display fields, even on local demo broadcasts.
export function spotlightLook(value: unknown): CharacterLook | undefined {
  const v = value as Partial<CharacterLook> | null;
  if (!v || !isCharacterId(v.characterId)) return;
  return {
    characterId: v.characterId,
    color: isCharacterColor(v.color) ? v.color : characterDefaultColor(v.characterId),
    item: isCharacterItem(v.item) ? v.item : "none",
    hair: v.hair && hairstyles.includes(v.hair) ? v.hair : undefined,
    outfit: v.outfit && outfits.includes(v.outfit) ? v.outfit : undefined,
    face: typeof v.face === "string" && /^[0-4]{4}[0-3][0-4]$/.test(v.face) ? v.face : undefined,
  };
}
