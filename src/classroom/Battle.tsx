"use client";
import { type CSSProperties } from "react";
import { teamScores, teams } from "./teams";
import type { Player } from "./model";
import { CharacterPicture } from "@/components/CharacterPicture";

export function TeamLabel({ team }: { team?: number | null }) {
  const t = team == null ? null : teams[team];
  return t ? (
    <span style={{ color: t.color }}>
      {t.symbol} {t.name}{" "}
    </span>
  ) : null;
}
type Seat = Pick<Player, "id" | "name" | "team" | "score" | "look"> & {
  previous?: number;
};
export function Battle({
  count,
  players,
  phase,
  mine,
}: {
  count: number;
  players: Seat[];
  phase: string;
  mine?: string;
}) {
  const rows = teamScores(count, players);
  const lobby = phase === "lobby",
    finished = phase === "finished";
  const top = rows[0].score;
  const leaders = rows.filter((r) => r.rank === 1);
  const winner = leaders.map((t) => t.name).join(" & ");
  const heading = lobby
    ? "Team Battle"
    : !top
      ? finished
        ? "No points scored"
        : "Team standings"
      : leaders.length > 1
        ? "Tied for first · " + winner
        : winner + (finished ? " wins!" : " leads");
  return (
    <div className="battle">
      <div className="line">
        <h2 aria-live="polite">{heading}</h2>
        <small>
          {lobby ? "Assigned in join order · " : ""}Average points per player
        </small>
      </div>
      <div className="squads">
        {rows.map((t) => {
          const own = t.members.some((p) => p.id === mine);
          const hero = players
            .filter((p) => p.team === t.index)
            .sort((a, b) => b.score - a.score)[0];
          return (
            <details
              key={t.index}
              className={own ? "mine" : undefined}
              style={{ "--team": t.color } as CSSProperties}
            >
              <summary>
                <div className="team-head">
                  <span>
                    {t.symbol} {t.name}
                  </span>
                  {hero && (
                    <CharacterPicture {...hero.look} className="size-10" />
                  )}
                </div>
                <small>
                  {own ? "Your team · " : ""}
                  {t.members.length}{" "}
                  {t.members.length === 1 ? "player" : "players"} ▾
                </small>
                {!lobby && (
                  <>
                    <div className="team-total">
                      <b>
                        #{t.rank} {t.gain > 0 && !finished ? "↑" + t.gain : ""}
                      </b>
                      <strong>
                        {t.score.toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}
                      </strong>
                    </div>
                    <div className="team-track">
                      <div
                        style={{
                          width: top ? (100 * t.score) / top + "%" : "0%",
                        }}
                      />
                    </div>
                  </>
                )}
              </summary>
              <ul>
                {t.members.map((p) => (
                  <li key={p.id}>
                    <span>
                      {p.name}
                      {mine === p.id ? " (you)" : ""}
                    </span>
                    {!lobby && <b>{p.score}</b>}
                  </li>
                ))}
                {!t.members.length && <li>Waiting for a player</li>}
              </ul>
            </details>
          );
        })}
      </div>
    </div>
  );
}
