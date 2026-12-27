"use client";

import Character3D from "@/components/Character3D";
import { type CharacterLook } from "@/lib/characters";

export default function CharacterPreview3D({
  close,
  voice,
  look,
  move,
  onReady,
}: {
  move: string;
  voice?: React.RefObject<(() => number) | null>;
  close?: boolean;
  look: CharacterLook;
  onReady: (id: (typeof look)["characterId"]) => void;
}) {
  return (
    <Character3D
      characterId={look.characterId}
      color={look.color}
      close={close}
      voice={voice}
      face={look.face}
      rewards={look.rewards}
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
