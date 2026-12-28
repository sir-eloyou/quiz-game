"use client";
import { hasEqualScore } from "@/lib/podiumReveal";
import { useState, useEffect, useRef } from "react";
import { CHARACTERS } from "@/lib/characters";
import { useQuizSounds } from "@/lib/sounds";
import { PodiumReveal, prewarmPodium } from "@/classroom/PodiumReveal";
import { CharacterPicture } from "@/components/CharacterPicture";
import type { Row } from "@/classroom/model";
import "./standings.css";
type Entry = { name: string; score: number; hero: string; ready?: boolean };
const character = (id: string) =>
  CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
export function Standings({
  players,
  phase,
  me,
  last = false,
}: {
  players: Entry[];
  phase: string;
  me?: string;
  last?: boolean;
}) {
  const [limit, select] = useState(5);
  const audio = useQuizSounds();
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
    if (last && phase === "reveal") prewarmPodium(rows);
    const next = new Map<string, number>();
    for (const p of sorted) {
      const before = prev.current.get(p.name);
      if (before !== undefined && p.score > before)
        next.set(p.name, p.score - before);
      prev.current.set(p.name, p.score);
    }
    if (next.size || phase === "open") update(next);
  }, [signature, phase, last]);
  const shown = sorted.slice(0, limit);
  // Same stable ordinal positions and equal-score labels as PodiumReveal.
  const rank = (p: Entry) => sorted.indexOf(p) + 1;
  const hasPoints = sorted.some((p) => p.score > 0);
  const mine = players.find((p) => p.name === me);
  return (
    <>
      {phase === "finished" && (
        <div className="desk show-room">
          <PodiumReveal
            players={rows}
            animate
            personalWinnerId={me}
            audio={audio}
            onStart={() => {}}
            onComplete={() => {}}
          />
        </div>
      )}
      <div className="match-board">
        <div className="board-tools">
          <b>
            {lobby ? "Lobby" : "Leaderboard"} · {players.length}{" "}
            {players.length === 1 ? "player" : "players"}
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
        <ol className={shown.length > 5 ? "board-wide" : ""}>
          {shown.map((p, i) => (
            <li
              key={p.name}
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
              <span aria-hidden>
                <CharacterPicture characterId={character(p.hero).id} />
              </span>
              <strong>
                {p.name}
                {p.name === me ? " · You" : ""}
              </strong>
              <div>
                {lobby ? (
                  p.ready ? (
                    "✓ Ready"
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
