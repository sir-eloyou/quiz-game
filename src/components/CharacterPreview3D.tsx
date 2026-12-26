"use client";

import Character3D from "@/components/Character3D";
import { type CharacterLook } from "@/lib/characters";

export default function CharacterPreview3D({
  close,
  look,
  move,
  onReady,
}: {
  move: string;
  close?: boolean;
  look: CharacterLook;
  onReady: (id: (typeof look)["characterId"]) => void;
}) {
  return (
    <Character3D
      characterId={look.characterId}
      color={look.color}
      close={close}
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
