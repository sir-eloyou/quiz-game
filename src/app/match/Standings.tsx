"use client";
import { hasEqualScore } from "@/lib/podiumReveal";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { publicHeroCatalog } from "@/lib/characters";
import { useQuizSounds } from "@/lib/sounds";
import { PodiumReveal, prewarmPodium } from "@/classroom/PodiumReveal";
import { CharacterPicture } from "@/components/CharacterPicture";
import { RaceHero } from "@/components/RaceHero";
import type { Row } from "@/classroom/model";
import "./standings.css";
type Entry = { name: string; score: number; hero: string; ready?: boolean };
const character = (id: string) =>
  publicHeroCatalog.find((c) => c.id === id) ?? publicHeroCatalog[0];
export function Standings({
  players,
  phase,
  me,
  last = false,
  spectator = false,
  podium = true,
  animateRanks = spectator,
  sharedAudio,
  onPodiumComplete,
}: {
  players: Entry[];
  phase: string;
  me?: string;
  last?: boolean;
  spectator?: boolean;
  podium?: boolean;
  animateRanks?: boolean;
  sharedAudio?: ReturnType<typeof useQuizSounds>;
  onPodiumComplete?:()=>void;
}) {
  const [limit, select] = useState(5);
  const localAudio = useQuizSounds();
  const audio=sharedAudio??localAudio;
  const prev = useRef(new Map<string, number>());
  const [gains, update] = useState(new Map<string, number>());
  const lobby = phase === "ready" || phase === "lobby";
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const rows: Row[] = sorted.map((p) => {
    const c = character(p.hero);
    return {
      id: p.name,
      name: p.name,
      score: p.score,
      look: { characterId: c.id, color: c.defaultColor, item: "none" },
      streak: 0,
      previous: 0,
      answered: false,
    };
  });
  const signature = JSON.stringify(sorted.map((p) => [p.name, p.score]));
  useEffect(() => {
    if (podium && last && phase === "reveal") prewarmPodium(rows);
    const next = new Map<string, number>();
    for (const p of sorted) {
      const before = prev.current.get(p.name);
      if (before !== undefined && p.score > before)
        next.set(p.name, p.score - before);
      prev.current.set(p.name, p.score);
    }
    if (next.size || phase === "open") update(next);
  }, [signature, phase, last, podium]);
  const shown = sorted.slice(0, limit);
  const board = useRef<HTMLOListElement>(null);
  const hadScores = useRef(false);
  const previous = useRef(new Map<string, number>());
  const previousSlots = useRef(new Map<string,{x:number;y:number}>());
  const running = useRef(new Map<string,Animation>());
  const priorLimit = useRef(limit);
  const [rises, setRises] = useState(new Map<string, number>());
  useLayoutEffect(() => {
    const list = board.current;
    if (!animateRanks || !list) return;
    const old = previous.current;
    const oldSlots=previousSlots.current;
    previous.current = new Map(sorted.map((p, i) => [p.name, i]));
    const moves = new Map<string, number>();
    const nodes = Array.from(list.children) as HTMLElement[];
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Read the new grid once. Each old rank maps to a slot even in two columns.
    const slots = nodes.map((el) => ({
      x: el.offsetLeft,
      y: el.offsetTop,
      height: el.offsetHeight,
    }));
    previousSlots.current=new Map(shown.map((p,i)=>[p.name,slots[i]]));
    const resized=priorLimit.current!==limit;
    priorLimit.current=limit;
    const reordered =
      !resized && !lobby &&
      phase !== "finished" &&
      sorted.some((p, i) => old.has(p.name) && old.get(p.name) !== i);
    if (reordered) {
      nodes.forEach((el, i) => {
        const name = sorted[i].name;
        const from = old.get(name);
        const active=running.current.get(name);
        const matrix=active?getComputedStyle(el).transform:"none";
        const current=matrix!=="none"?new DOMMatrixReadOnly(matrix):undefined;
        active?.cancel(); running.current.delete(name);
        if (from === undefined || (from === i&&!current)) return;
        if (from > i && hadScores.current) moves.set(name, from - i);
        if (!animate || !el.animate || !el.getClientRects().length) return;
        const slot = slots[i];
        const prior=oldSlots.get(name);
        const dx = (prior ? prior.x - slot.x : 0)+(current?.m41??0);
        const dy = (prior ? prior.y - slot.y : slot.height)+(current?.m42??0);
        // New arrivals glide into the cut. Bound travel in Everyone view.
        const shift = Math.sign(dy) * Math.min(Math.abs(dy), slot.height * 4);
        const motion=el.animate(
          [
            {
              transform: `translate(${dx}px, ${shift}px)`,
              opacity: prior ? 1 : 0,
            },
            { transform: "translate(0, 0)", opacity: 1 },
          ],
          { duration: 1100, easing: "cubic-bezier(.45,0,.3,1)" },
        );
        running.current.set(name,motion);
        motion.onfinish=()=>{if(running.current.get(name)===motion)running.current.delete(name);};
      });
    }
    for(const [name,motion] of running.current){if(!shown.some(p=>p.name===name)||resized||!animate||phase==="finished"){motion.cancel();running.current.delete(name);}}
    hadScores.current = sorted.some((p) => p.score > 0);
    setRises(moves);
  }, [animateRanks, signature, phase, lobby, limit]);
  // Same stable ordinal positions and equal-score labels as PodiumReveal.
  const rank = (p: Entry) => spectator?1+sorted.filter(x=>x.score>p.score).length:sorted.indexOf(p)+1;
  const hasPoints = sorted.some((p) => p.score > 0);
  const mine = players.find((p) => p.name === me);
  return (
    <>
      {phase === "finished" && podium && (
        <div className="desk show-room">
          <PodiumReveal
            players={rows}
            animate
            personalWinnerId={me}
            audio={audio}
            onStart={() => {}}
            onComplete={() => onPodiumComplete?.()}
          />
        </div>
      )}
      <div className="match-board">
        {(!spectator || players.length > 0) && (
          <div className="board-tools">
            <b>
              {spectator ? (
                lobby ? (
                  "Players"
                ) : (
                  "Leaderboard"
                )
              ) : (
                <>
                  {lobby ? "Lobby" : "Leaderboard"} · {players.length}{" "}
                  {players.length === 1 ? "player" : "players"}
                </>
              )}
            </b>
            {players.length > 5 && (
              <div role="group" aria-label="Leaderboard size">
                {[5, 10, Math.max(50, players.length)].map((n) => (
                  <button
                    key={n}
                    aria-pressed={limit === n}
                    onClick={() => select(n)}
                  >
                    {n >= 50 ? "Everyone" : "Top " + n}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <ol ref={board} className={shown.length > 5 ? "board-wide" : ""}>
          {shown.map((p, i) => (
            <li
              key={p.name}
              data-climb={rises.has(p.name) || undefined}
              data-me={p.name === me}
              data-lead={!lobby && sorted[0].score === p.score && p.score > 0}
            >
              <b>
                {lobby
                  ? i + 1
                  : !hasPoints && phase !== "finished"
                    ? "–"
                    : "#" + rank(p)}
              </b>
              {spectator && phase !== "finished" ? (
                <RaceHero
                  interactive={false}
                  look={rows[i].look}
                  rank={i}
                  size={76}
                  celebrate={
                    rises.has(p.name)
                      ? "Top move"
                      : gains.has(p.name)
                        ? "Cheer"
                        : "Idle"
                  }
                />
              ) : (
                <span aria-hidden>
                  <CharacterPicture characterId={character(p.hero).id} />
                </span>
              )}
              <strong>
                {p.name}
                {p.name === me ? " · You" : ""}
                {rises.has(p.name) && (
                  <span
                    className="tv-rise"
                    aria-label={`Up ${rises.get(p.name)} places`}
                  >
                    ↑{rises.get(p.name)}
                  </span>
                )}
              </strong>
              <div>
                {lobby ? (
                  p.ready ? (
                    "✓ Ready"
                  ) : spectator && phase === "lobby" ? (
                    "Joined"
                  ) : (
                    "Waiting"
                  )
                ) : (
                  <>
                    {!!gains.get(p.name) && (
                      <small key={p.score}>+{gains.get(p.name)} </small>
                    )}
                    {hasPoints && hasEqualScore(sorted, i) && (
                      <span className="board-equal" aria-label="Equal score">
                        Tied
                      </span>
                    )}
                    {p.score.toLocaleString()}
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
        {mine && !shown.includes(mine) && (
          <p>
            You ·{" "}
            {lobby
              ? mine.ready
                ? "Ready"
                : "Waiting"
              : "#" + rank(mine) + " · " + mine.score.toLocaleString() + " pts"}
          </p>
        )}
      </div>
    </>
  );
}
