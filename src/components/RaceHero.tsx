"use client";
import { useEffect, useRef } from "react";
import { CharacterPicture } from "./CharacterPicture";
import { useHeroMove } from "./useHeroMove";
import {useDataSaver,isDataSaverEnabled} from "@/lib/dataSaver";
import "./race-hero-surface.css";
import { characterName, type CharacterLook } from "@/lib/characters";

export function RaceHero({
  look,
  rank,
  celebrate,
  size = 62,
  podium = false,
  interactive = true,
}: {
  look: CharacterLook;
  rank: number;
  celebrate: string;
  size?: number;
  podium?: boolean;
  interactive?: boolean;
}) {
  const saver=useDataSaver();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { move, perform } = useHeroMove(look.characterId);
  const action = useRef(move);
  useEffect(() => {
    action.current = move;
  }, [move]);
  const { characterId, color, hair, item, outfit, face, rewards } = look;
  useEffect(() => {
    const target = canvas.current;
    if (saver || isDataSaverEnabled() || !target || typeof IntersectionObserver === "undefined") return;
    let visible = false,
      cancelled = false,
      stop: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) {
        stop?.();
        stop = undefined;
        return;
      }
      import("./raceRenderer")
        .then(({ mount }) => {
          if (!visible || cancelled || stop || !target.isConnected) return;
          stop = mount(
            target,
            { characterId, color, hair, item, outfit, face, rewards },
            rank,
            celebrate,
            podium,
            () => action.current,
          );
        })
        .catch(() => {
          target.dataset.failed = "true";
        });
    });
    observer.observe(target);
    return () => {
      cancelled = true;
      observer.disconnect();
      stop?.();
    };
  }, [
    characterId,
    color,
    hair,
    item,
    outfit,
    face,
    rewards,
    rank,
    celebrate,
    podium,saver,
  ]);
  const Tag=interactive?"button":"div";
  return (
    <Tag
      {...(interactive?{type:"button" as const,onClick:perform,"aria-label":"Random move with "+characterName(characterId)}:{role:"img","aria-label":characterName(characterId)})}
      className="race-hero"
      style={{ width: size, height: size }}
      data-reaction={move === "Idle" ? celebrate : move}
    >
      {!saver&&<canvas ref={canvas} width={128} height={128} aria-hidden="true" />}
      <CharacterPicture
        {...look}
        clip={move === "Idle" ? celebrate : move}
        className="size-full"
      />
    </Tag>
  );
}

import {
  isCharacterId,
  isCharacterColor,
  isCharacterItem,
  characterDefaultColor,
} from "@/lib/characters";
export function ClassicRaceHero({
  player,
  celebrate,
  size,
  podium = false,
}: {
  player: {
    rank: number;
    character_id?: string | null;
    character_color?: string | null;
    character_item?: string | null;
  };
  celebrate: string;
  size: number;
  podium?: boolean;
}) {
  const characterId = isCharacterId(player.character_id)
    ? player.character_id
    : "fox";
  return (
    <RaceHero
      rank={player.rank - 1}
      celebrate={celebrate}
      size={size}
      podium={podium}
      look={{
        characterId,
        color: isCharacterColor(player.character_color)
          ? player.character_color
          : characterDefaultColor(characterId),
        item: isCharacterItem(player.character_item)
          ? player.character_item
          : "none",
      }}
    />
  );
}
