"use client";
import { useState, type CSSProperties } from "react";
import { RaceHero } from "@/components/RaceHero";
import type { Power, State, Row } from "./model";
import "./circuit.css";

const powers = [
  ["double", "2×", "Double points", "Double the points of a correct answer."],
  ["shield", "◆", "Shield", "Keep your streak if your answer is wrong."],
  ["hint", "−2", "Hint", "Remove two incorrect choices."],
] as const;
export function PowerBar({
  s,
  locked,
  use,
  demo,
}: {
  s: State;
  locked: boolean;
  use: (power: Power) => void;
  demo: boolean;
}) {
  const used = s.powers || {};
  const selected = powers.find(([key]) => used[key] === s.idx);
  const canHint =
    ["Multiple choice", "Image quiz"].includes(s.q.kind) &&
    s.q.options.length >= 4;
  return (
    <div className="power-bar">
      <strong>
        {demo ? "Try a power for Ari" : "Power-ups"} · One use each
      </strong>
      <div>
        {powers.map(([key, icon, label, info]) => (
          <button
            type="button"
            key={key}
            title={info}
            aria-pressed={selected?.[0] === key}
            disabled={
              locked ||
              !!selected ||
              used[key] !== undefined ||
              (key === "hint" && !canHint)
            }
            onClick={() => use(key)}
          >
            <b>{icon}</b>
            {label}
            {used[key] !== undefined && " ✓"}
          </button>
        ))}
      </div>
      <small role="status">
        {selected
          ? selected[2] + " active · " + selected[3]
          : "Choose one before answering. Shield protects your streak. Hint needs 4+ single-choice options."}
      </small>
    </div>
  );
}
export function Circuit({ s, list }: { s: State; list: Row[] }) {
  const mine = list.findIndex((p) => p.id === s.mine);
  const [page, change] = useState(Math.max(0, Math.floor(mine / 5)));
  const live = s.phase === "open";
  const final = s.idx === s.total - 1;
  const old = [...s.board].sort((a, b) => b.previous - a.previous);
  const max = Math.max(1, s.distance || s.total * 1000);
  // A fixed scale between laps keeps runners moving forward. On the
  // final reveal normalize that same scale to put the leader at the flag.
  const progress = (n: number) => Math.min(0.94, (n / (0.5 * max + n)) * 1.22);
  const peak = Math.max(1, list[0]?.score || 0);
  const start = page * 5;
  const pages = Math.ceil(list.length / 5);
  const mover = list.reduce(
    (best, p, i) => Math.max(best, old.indexOf(p) - i),
    0,
  );
  return (
    <section className="circuit" aria-label="Race track">
      <header>
        <div>
          <small>QUIZ GRAND PRIX</small>
          <h2>{live ? "Live grid" : final ? "Finish line" : "Race track"}</h2>
        </div>
        <b>{final ? "Final lap" : "Lap " + (s.idx + 1) + " / " + s.total}</b>
      </header>
      {list.slice(start, start + 5).map((p, lane) => {
        const rank = start + lane;
        const gain = old.indexOf(p) - rank;
        const from = progress(p.previous);
        const to = live
          ? from
          : final
            ? progress(p.score) / progress(peak)
            : progress(p.score);
        const run = live ? p.answered && !s.paused : to > from;
        return (
          <div
            className={"lane" + (p.id === s.mine ? " my-lane" : "")}
            key={p.id}
          >
            <div className="driver">
              <b>#{rank + 1}</b>
              <strong>{p.name}</strong>
              {live && p.answered && <em>✓ In</em>}
              {gain > 0 && <em>↑ {gain}</em>}
              {p.last?.power && (
                <span>
                  {powers.find(([key]) => key === p.last?.power)?.[2]}
                </span>
              )}
              <b>{p.score.toLocaleString()}</b>
            </div>
            <div className="road">
              <div
                className="course"
                style={
                  {
                    "--from": 100 * from + "%",
                    "--to": 100 * to + "%",
                  } as CSSProperties
                }
              >
                <i />
                <div className="runner">
                  <RaceHero
                    size={64}
                    rank={rank}
                    look={p.look}
                    celebrate={run ? "Run" : "Idle"}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}
      <footer>
        {pages > 1 && (
          <button
            disabled={!page}
            onClick={() => change(page - 1)}
            aria-label="Previous racers"
          >
            ‹
          </button>
        )}
        <span>
          {pages > 1
            ? `Ranks ${start + 1}–${Math.min(start + 5, list.length)} of ${list.length}`
            : mover > 0
              ? "Biggest climb ↑ " + mover
              : "Ranked by game points"}
        </span>
        {pages > 1 && (
          <button
            disabled={page >= pages - 1}
            onClick={() => change(page + 1)}
            aria-label="Next racers"
          >
            ›
          </button>
        )}
      </footer>
    </section>
  );
}
