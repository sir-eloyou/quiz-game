"use client";

import Link from "next/link";
import { readLocalLook } from "@/lib/localLook";
import { useEffect, useRef, useState } from "react";
import { CHARACTERS, characterCategory, freeHeroes, DEFAULT_LOOK, type CharacterId, type CharacterLook } from "@/lib/characters";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { HeroModel } from "./CharacterPicker";
import { useHeroVoice } from "./useHeroVoice";
import { HeroVoiceCaption } from "./HeroVoiceCaption";
import { LinkedClassHero } from "./LinkedClassHero";
import { useLinkedClassHero } from "@/classroom/useLinkedClassHero";

// Each shuffle uses the full existing roster, omitting the currently displayed
// hero. Exhaust the bag before making a new one; no same-hero boundary repeat.
function shuffledBag(current: CharacterId): CharacterId[] {
  const ids = CHARACTERS.map((c) => c.id).filter((id) => id !== current);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}
export function Arena({ signedIn, account }: { signedIn: boolean; account?:string }) {
  const linked=useLinkedClassHero(account);
  const showLinked=!!account&&linked.status!=="guest"&&linked.status!=="none";
  const [heroId, select] = useState<CharacterId>(DEFAULT_LOOK.characterId);
  const current = useRef<CharacterId>(DEFAULT_LOOK.characterId);
  const upcoming = useRef<CharacterId[]>([]);
  const previous = useRef<CharacterId[]>([]);
  const [canGoBack, setCanGoBack] = useState(false);
  const [chosen,setChosen]=useState(false);
  const [saved, remember] = useState<CharacterLook>();
  useEffect(() => {
    function restore() {
      const look = readLocalLook();
      const next = look?.characterId ?? DEFAULT_LOOK.characterId;
      remember(look);
      setChosen(Boolean(look && look.characterId !== "fox"));
      current.current = next;
      upcoming.current = [];
      previous.current = [];
      setCanGoBack(false);
      select(next);
    }
    restore();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  const hero = CHARACTERS.find(c=>c.id===heroId) ?? CHARACTERS[0];
  const category = characterCategory(hero.id);
  const voice=useHeroVoice(hero.id);
  function cycle(direction: -1 | 1) {
    const outgoing = current.current;
    let next: CharacterId | undefined;
    if (direction < 0) {
      next = previous.current.pop();
      if (!next) return;
    } else {
      // A previous action may put a previously displayed hero back on stage.
      // Skip that hero if it is still in the current shuffle.
      do {
        if (!upcoming.current.length) upcoming.current = shuffledBag(outgoing);
        next = upcoming.current.pop();
      } while (next === outgoing);
      if (!next) return;
      previous.current.push(outgoing);
      if (previous.current.length > 104) previous.current.shift();
    }
    voice.stop();
    current.current = next;
    select(next);
    setChosen(true);
    setCanGoBack(previous.current.length > 0);
  }
  return (
    <section className="arena quest-landscape">
      <svg className="quest-scenery" viewBox="0 0 1100 400" preserveAspectRatio="none" aria-hidden>
        <defs>
          <path id="fir" d="M0 0 -6 16 -3 15 -10 30 -5 28 -14 45 14 45 5 28 10 30 3 15 6 16Z"/>
        </defs>
        <path fill="#664081" d="M0 320 212 210 327 277 575 138 738 261 940 154 1000 181 1100 90V400H0Z"/>
        <path fill="#472d72" d="M0 330 317 260 473 288 636 211 783 309 967 220 1016 245 1100 191V400H0Z"/>
        <path fill="#36205b" d="M0 370 390 290 508 250 805 340 1100 273V400H0Z"/>
        <g fill="#231844">
          {Array.from({length:52},(_,i)=>{
            const x=448+i*13, y=Math.round(287+Math.sin(i/12)*54-(i*17%23));
            return <use key={i} href="#fir" transform={`translate(${x} ${y}) scale(${0.58+(i*13%15)/17})`}/>
          })}
          <path d="M0 400 440 311Q830 442 1100 269V400Z"/>
        </g>
      </svg>
      <div className="pitch">
        <p className="kicker">
          <span /> Covenant Quest
        </p>
        <h1 className="gospel-headline">
          Discover the Joy of <em>Learning the Gospel</em>
        </h1>
        <p className="intro">
          Play solo or challenge others. {!signedIn && "Try a guest match."}
        </p>
        <div className="actions">
          <Link href="/match"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 3l3 1 12 12-3 3L4 7zM14 20l6-6m-3 3 4 4M14 8l5-5 2 1-1 3-4 4M9 15l-6 6m1-7 6 6"/></svg> Find Match</Link>
          <Link
            href={
              !showLinked && chosen && freeHeroes.some(c=>c.id===hero.id) ? `/join?hero=${hero.id}` : "/join"
            }
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4h8v16h-8M3 12h12m-5-5 5 5-5 5"/></svg> Join Game
          </Link>
          <Link href={signedIn ? "/classroom" : "/login"}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v16M4 12h16"/></svg> Create / Host
          </Link>
        </div>
      </div>
      <div className="arena-hero">
      {showLinked?<LinkedClassHero state={linked}/>:<>
      <div className="stage">
        <div className="orbit" aria-hidden>
          <i>✦</i>
          <i>✦</i>
          <i>✦</i>
          <i>✦</i>
        </div>
        <div className="platform" />
        <div className="figure" data-home-hero={hero.id}>
          <HeroModel
            voice={voice.mouth}
            onTap={voice.play}
            tapLabel={`Hear ${hero.name} and see a random move`}
            value={
              saved?.characterId === hero.id
                ? saved
                : {
                    characterId: hero.id,
                    hair: scriptureHero(hero.id) ? undefined : hero.id === "fox" ? "tails" : "short",
                    color: hero.defaultColor,
                    item: "none",
                  }
            }
          />
        </div>
        <div className="cycle">
          <button aria-label="Previous hero" disabled={!canGoBack} onClick={() => cycle(-1)}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <div aria-live="polite">
            <b>{hero.name}</b>
            <small>
              {category} · {freeHeroes.some(c=>c.id===hero.id)?"Tap to hear":"Class unlock · Tap to hear"}
            </small>
          </div>
          <button aria-label="Next hero" onClick={() => cycle(1)}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
      <HeroVoiceCaption voice={voice} controls={false}/>
      </>}
      </div>
    </section>
  );
}

