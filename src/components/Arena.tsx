"use client";

import Link from "next/link";
import { useState } from "react";
import { CHARACTERS } from "@/lib/characters";
import { HeroModel } from "./CharacterPicker";

export function Arena({ signedIn }: { signedIn: boolean }) {
  const [index, select] = useState(0);
  const hero = CHARACTERS[index];
  const cycle = (n: number) => select(i => (i + n + CHARACTERS.length) % CHARACTERS.length);
  return (
    <section className="arena">
      <div className="pitch">
        <p className="kicker"><span /> Live multiplayer quiz</p>
        <h1>Quiz time.<br /><em>Game on!</em></h1>
        <p className="intro">Pick your hero and race your friends to the podium. Play on your phone or host on the big screen.</p>
        <div className="actions">
          <Link href={`/join?hero=${hero.id}`}>Join a game <span aria-hidden>→</span></Link>
          <Link href={signedIn ? "/classroom" : "/login"}>{signedIn ? "Teacher desk" : "Host a quiz"}</Link>
        </div>
        <Link href="/demo" className="mt-5 inline-block font-bold text-teal-200 underline underline-offset-4">Try a classroom demo →</Link>
      </div>
      <div className="stage">
        <div className="orbit" aria-hidden><i>✦</i><i>✦</i><i>✦</i><i>✦</i></div>
        <div className="platform" />
        <div className="figure">
          <HeroModel value={{characterId:hero.id, color:hero.defaultColor, item:"none"}} />
        </div>
        <div className="cycle">
          <button aria-label="Previous hero" onClick={() => cycle(-1)}>‹</button>
          <div aria-live="polite"><b>{hero.name}</b><small>Tap for a move</small></div>
          <button aria-label="Next hero" onClick={() => cycle(1)}>›</button>
        </div>
      </div>
    </section>
  );
}
