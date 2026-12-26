import {
  isCharacterId,
  isCharacterColor,
  isCharacterItem,
  hairstyles,
  outfits,
  type CharacterLook,
} from "./characters";
import { faceCode } from "./faces";

const key = "quiz.studio.look.v1";

// Only for local previews. Classroom ownership and purchases are server-managed.
export function readLocalLook(): CharacterLook | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    if (
      !v ||
      !isCharacterId(v.characterId) ||
      !isCharacterColor(v.color) ||
      !isCharacterItem(v.item) ||
      (v.hair !== undefined && !hairstyles.includes(v.hair)) ||
      (v.outfit !== undefined && !outfits.includes(v.outfit))
    )
      return;
    return {
      characterId: v.characterId,
      color: v.color,
      item: v.item,
      hair: v.hair,
      outfit: v.outfit,
      face: v.face === undefined ? undefined : faceCode(v.characterId, v.face),
    };
  } catch {
    return;
  }
}

export function saveLocalLook(look: CharacterLook) {
  localStorage.setItem(key, JSON.stringify(look));
}
