"use client";

import Character3D from "@/components/Character3D";
import { type CharacterLook } from "@/lib/characters";

export default function CharacterPreview3D({
  look,
  move,
  onReady,
}: {
  move: string;
  look: CharacterLook;
  onReady: (id: (typeof look)["characterId"]) => void;
}) {
  return (
    <Character3D
      characterId={look.characterId}
      color={look.color}
      hair={look.hair}
      outfit={look.outfit}
      item={look.item}
      clip={move}
      loop={move === "Idle"}
      turn
      fill
      onReady={onReady}
    />
  );
}
