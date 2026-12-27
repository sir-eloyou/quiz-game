"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { RaceHero } from "@/components/RaceHero";
import { DEFAULT_LOOK } from "@/lib/characters";
import type { State, Row } from "./model";
import { teams } from "./teams";
import "./arena.css";
function BossPicture(){return (<svg viewBox="0 0 180 140">
          <path fill="#ffbd51" d="M51 61L30 6 80 39M129 61L150 6 100 39" />
          <path
            fill="#9863fc"
            d="M90 14L142 42 150 90 114 125H66L30 90 38 42Z"
          />
          <path fill="#2c1848" d="M90 64L137 46 132 95 90 113 48 95 43 46Z" />
          <path fill="#ffda54" d="M57 64L84 77 61 81ZM123 64L96 77 119 81Z" />
          <path fill="#70fff5" d="M90 19L103 37 90 55 77 37Z" />
          <path fill="white" d="M70 90H80L76 101M110 90H100L104 101" />
        </svg>)}
const CrystalBoss = dynamic(() => import("./CrystalBoss"), { ssr: false, loading:()=> <BossPicture/> });
export function Monster({ down, hit }: { down: boolean; hit: boolean }) {
  const [webgl, enable] = useState(false),
    [still, reduce] = useState(true);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => reduce(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      enable(!!gl);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {}
    return () => motion.removeEventListener("change", sync);
  }, []);
  return (
    <div className="crystal" data-down={down} data-hit={hit} aria-hidden>
      {webgl && !still ? (
        <CrystalBoss still={still || down} />
      ) : (
        <BossPicture/>
      )}
    </div>
  );
}
const hits = (rows: Row[]) => rows.reduce((n, p) => n + (p.hits ?? 0), 0);
export function ArenaStage({ s,settled=false }: { s: State;settled?:boolean }) {
  const { board, phase } = s,
    total = s.gradedTotal ?? 0,
    done = phase === "finished",
    lobby = phase === "lobby",
    reveal = phase === "reveal";
  const round = reveal ? board.filter((p) => p.last?.correct).length : 0;
  const empty = total === 0;
  if (s.arena === "boss") {
    const hp = Math.ceil(board.length * total * 0.6),
      left = Math.max(0, hp - hits(board)),
      down = hp > 0 && !left;
    return (
      <section className="arena-pane titan" aria-label="Boss Battle">
        <Monster down={down} hit={!settled&&round > 0} />
        <div>
          <small>BOSS BATTLE · CRYSTAL TITAN</small>
          <h2 aria-live="polite">
            {empty
              ? "No graded rounds"
              : down
                ? "Titan defeated!"
                : done
                  ? "Titan survived"
                  : lobby
                    ? "One class, one boss"
                    : left + " HP left"}
          </h2>
          <div
            className="hp-meter"
            role="meter"
            aria-label="Titan health"
            aria-valuenow={left}
            aria-valuemin={0}
            aria-valuemax={hp || 1}
          >
            <div style={{ width: (hp ? (100 * left) / hp : 100) + "%" }} />
          </div>
          <strong>
            {lobby
              ? "Target · 60% class accuracy"
              : hits(board) + " / " + hp + " hits"}
          </strong>
          <p>
            {reveal && round > 0
              ? "+" + round + " hits this round"
              : done
                ? "Each correct answer dealt one hit."
                : "Each correct answer deals one hit. Skips and polls don’t count."}
          </p>
        </div>
      </section>
    );
  }
  const sides = [0, 1].map((i) => board.filter((p) => p.team === i));
  const [a, b] = sides.map((side) => hits(side) / Math.max(side.length, 1));
  const diff = a - b,
    lead = diff > 0 ? 0 : 1;
  const offset = (diff / Math.max(1, a, b)) * 33;
  return (
    <section className="arena-pane rope-stage" aria-label="Tug of War">
      <small>TUG OF WAR · BLAZE VS TIDE</small>
      <h2 aria-live="polite">
        {empty
          ? "No graded rounds"
          : lobby
            ? "Pull for your team"
            : diff === 0
              ? done
                ? "It’s a draw!"
                : "Even pull"
              : teams[lead].name + (done ? " wins!" : " leads")}
      </h2>
      <div className="pull-field">
        {sides.map((side, i) => (
          <div className="pull-side" key={i} data-pull={reveal&&!settled&&side.some(p=>p.last?.correct)} data-side={i} style={{ color: teams[i].color }}>
            <RaceHero
              look={side[0]?.look ?? { ...DEFAULT_LOOK, color: i ? "teal" : "red" }}
              rank={i}
              size={84}
              celebrate={
                done && diff !== 0 && lead === i
                  ? "Win"
                  : reveal && !settled && side.some((p) => p.last?.correct)
                    ? "Cheer"
                    : "Idle"
              }
            />
            <b>{teams[i].name}</b>
            <span>
              {hits(side)} hits · {side.length} players
            </span>
          </div>
        ))}
        <div className="hemp">
          <div style={{ left: 50 - offset + "%" }}>
            <i />
          </div>
        </div>
      </div>
      <p>
        {lobby
          ? "Two teams. Every correct answer pulls the rope."
          : "Correct answers per player · " +
            a.toFixed(2) +
            " vs " +
            b.toFixed(2)}
        {lobby ? " The highest average wins." : ""}
      </p>
    </section>
  );
}
