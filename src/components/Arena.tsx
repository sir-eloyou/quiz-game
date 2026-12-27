"use client";

import Link from "next/link";
import { readLocalLook } from "@/lib/localLook";
import { useEffect, useRef, useState } from "react";
import { CHARACTERS, characterCategory, freeHeroes, DEFAULT_LOOK, type CharacterId, type CharacterLook } from "@/lib/characters";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { HeroModel } from "./CharacterPicker";
import { useHeroVoice } from "./useHeroVoice";
import { HeroVoiceCaption } from "./HeroVoiceCaption";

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
export function Arena({ signedIn }: { signedIn: boolean }) {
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
    <section className="arena">
      <div className="pitch">
        <p className="kicker">
          <span /> Explore · Learn · Become
        </p>
        <h1>
          Seek wisdom.
          <br />
          <em>Take the quest.</em>
        </h1>
        <p className="intro">
          Choose a hero, explore new ideas, and turn every question into an adventure. Practice alone or play together on the big screen.
        </p>
        <div className="actions">
          <Link
            href={
              chosen && freeHeroes.some(c=>c.id===hero.id) ? `/join?hero=${hero.id}` : "/join"
            }
          >
            Join a game <span aria-hidden>→</span>
          </Link>
          <Link href={signedIn ? "/classroom" : "/login"}>
            {signedIn ? "Teacher desk" : "Host a quiz"}
          </Link>
        </div>
        <div className="quest-home-links">
          <Link href="/design-preview">Explore scripture study preview →</Link>
          <Link href="/demo/local-play">Practice without a room →</Link>
          <Link
            href="/demo"
            className="font-bold"
          >
            Try a classroom demo →
          </Link>
          <Link
            className="font-bold"
            href="/heroes"
          >
            Explore Heroes →
          </Link>
          <Link
            className="font-bold"
            href="/student"
          >
            My progress →
          </Link>
        </div>
      </div>
      <div className="arena-hero">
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
            ‹
          </button>
          <div aria-live="polite">
            <b>{hero.name}</b>
            <small>
              {category} · {freeHeroes.some(c=>c.id===hero.id)?"Tap to hear":"Class unlock · Tap to hear"}
            </small>
          </div>
          <button aria-label="Next hero" onClick={() => cycle(1)}>
            ›
          </button>
        </div>
      </div>
      <HeroVoiceCaption voice={voice} controls={false}/>
      </div>
    </section>
  );
}

