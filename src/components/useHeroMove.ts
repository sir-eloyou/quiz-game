"use client";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { scriptureHeroMotion } from "@/lib/scriptureHeroMotion";
import { useEffect, useState } from "react";
export function useHeroMove(id: string, loading = false) {
  const [move, play] = useState("Idle");
  const [last, remember] = useState("");
  useEffect(() => play("Idle"), [id]);
  useEffect(() => {
    if (move === "Idle" || loading) return;
    const timer = setTimeout(
      () => play("Idle"),
      scriptureHeroMotion(id)?.[0]===move ? 2400 : move === "Top move" ? 3000 : move === "Cheer" ? 1500 : 1200,
    );
    return () => clearTimeout(timer);
  }, [move, loading, id]);

  function perform() {
    const signature=scriptureHeroMotion(id)?.[0];
    if(signature){if(move==="Idle")play(signature);return;}
    const choices = (scriptureHero(id) ? ["Wave", "Bow"] : [
      "Cheer",
      "Top move",
      "Win",
      "Wave",
      "Bow",
      "Dance",
      "Backflip",
    ]).filter((m) => m !== last);
    const next = choices[Math.floor(Math.random() * choices.length)];
    remember(next);
    play(next);
  }

  return { move, perform };
}

