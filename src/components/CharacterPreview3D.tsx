"use client";

import Character3D from "@/components/Character3D";
import { type CharacterLook } from "@/lib/characters";

export default function CharacterPreview3D({
  look,
  cheer,
  onReady,
}: {
  cheer: boolean;
  look: CharacterLook;
  onReady: (id: (typeof look)["characterId"]) => void;
}) {
  return (
    <Character3D
      characterId={look.characterId}
      color={look.color}
      item={look.item}
      clip={cheer ? "Cheer" : "Idle"}
      loop={!cheer}
      turn
      fill
      onReady={onReady}
    />
  );
}