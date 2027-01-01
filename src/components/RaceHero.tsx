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
  tugGrip,
}: {
  look: CharacterLook;
  rank: number;
  celebrate: string;
  size?: number;
  podium?: boolean;
  interactive?: boolean;
  tugGrip?:0|1;
}) {
  const saver=useDataSaver();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { move, perform } = useHeroMove(look.characterId);
  const action = useRef(move);
  // Keep the rig mounted while the Tug direction changes.
  const event = useRef(celebrate);
  event.current = celebrate;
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
            () => event.current,
            podium,
            () => action.current,
            tugGrip,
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
    podium,saver,tugGrip,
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
      {tugGrip!==undefined&&<svg className="tug-grip-fallback" viewBox="0 0 120 120" aria-hidden="true">
        <g transform={tugGrip===0?undefined:"translate(120 0) scale(-1 1)"}>
          <path d="M39 88 Q40 98 49 96 L51 78 M77 88 Q83 98 78 95 L73 78" fill="none" stroke="#263249" strokeWidth="13" strokeLinecap="round"/>
          <path d="M39 88 Q40 98 49 96 L51 78 M77 88 Q83 98 78 95 L73 78" fill="none" stroke="#e0a879" strokeWidth="9" strokeLinecap="round"/>
          {[51,73].map((x,i)=><g key={x} transform={`translate(${x} ${i?76:77})`}>
            <rect x="-6" y="-5" width="13" height="10" rx="4" fill="#ffd0a3" stroke="#7d4b36" strokeWidth="1.4"/>
            <path d="M-3 -3v5m3-6v6m3-5v5" stroke="#b77d5e" strokeWidth="1.1" strokeLinecap="round"/>
          </g>)}
        </g>
      </svg>}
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
