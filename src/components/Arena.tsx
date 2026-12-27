"use client";

import Link from "next/link";
import { readLocalLook } from "@/lib/localLook";
import { useEffect, useState } from "react";
import { heroesForCategory, characterCategory, freeHeroes, DEFAULT_LOOK, type CharacterLook } from "@/lib/characters";
import { scriptureHero, type HeroCategory } from "@/lib/scriptureHeroes";
import { HeroCategoryTabs } from "./HeroCategoryTabs";
import { HeroModel } from "./CharacterPicker";
import { useHeroVoice } from "./useHeroVoice";
import { HeroVoiceCaption } from "./HeroVoiceCaption";

export function Arena({ signedIn }: { signedIn: boolean }) {
  const [index, select] = useState(0);
  const [chosen,setChosen]=useState(false);
  const [category,setCategory]=useState<HeroCategory>(characterCategory(DEFAULT_LOOK.characterId));
  const categoryHeroes=heroesForCategory(category);
  const [saved, remember] = useState<CharacterLook>();
  useEffect(() => {
    function restore() {
      const look = readLocalLook();
      const nextCategory=characterCategory(look?.characterId??DEFAULT_LOOK.characterId);
      remember(look);
      setChosen(Boolean(look && look.characterId!=="fox"));
      setCategory(nextCategory);
      select(Math.max(0,heroesForCategory(nextCategory).findIndex(c=>c.id===look?.characterId)));
    }
    restore();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  const hero = categoryHeroes[index]??categoryHeroes[0];
  const voice=useHeroVoice(hero.id);
  const cycle = (n: number) => {setChosen(true);select((i) => (i + n + categoryHeroes.length) % categoryHeroes.length)};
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
        <div className="mt-4"><HeroCategoryTabs category={category} onChange={next=>{setChosen(true);setCategory(next);select(0)}}/></div>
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
        <div className="figure">
          <HeroModel
            voice={voice.mouth}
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
          <button aria-label="Previous hero" onClick={() => cycle(-1)}>
            ‹
          </button>
          <div aria-live="polite">
            <b>{hero.name}</b>
            <small>
              {category} · {freeHeroes.some(c=>c.id===hero.id)?"Tap for a move":"Class unlock"}
            </small>
          </div>
          <button aria-label="Next hero" onClick={() => cycle(1)}>
            ›
          </button>
        </div>
      </div>
      <HeroVoiceCaption voice={voice}/>
      </div>
    </section>
  );
}

