"use client";

import Link from "next/link";
import { readLocalLook } from "@/lib/localLook";
import { useEffect, useState } from "react";
import { heroesForCategory, characterCategory, freeHeroes, DEFAULT_LOOK, type CharacterLook } from "@/lib/characters";
import { scriptureHero, type HeroCategory } from "@/lib/scriptureHeroes";
import { HeroCategoryTabs } from "./HeroCategoryTabs";
import { HeroModel } from "./CharacterPicker";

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
  const cycle = (n: number) => {setChosen(true);select((i) => (i + n + categoryHeroes.length) % categoryHeroes.length)};
  return (
    <section className="arena">
      <div className="pitch">
        <p className="kicker">
          <span /> Live multiplayer quiz
        </p>
        <h1>
          Quiz time.
          <br />
          <em>Game on!</em>
        </h1>
        <p className="intro">
          Pick your hero and race your friends to the podium. Play on your phone
          or host on the big screen.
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
        <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
          {" "}
          <Link
            href="/demo"
            className="inline-block font-bold text-teal-200 underline underline-offset-4"
          >
            Try a classroom demo →
          </Link>
          <Link
            className="inline-block font-bold text-yellow-200 underline underline-offset-4"
            href="/heroes"
          >
            Explore Heroes →
          </Link>
          <Link
            className="inline-block font-bold text-white underline underline-offset-4"
            href="/student"
          >
            My progress →
          </Link>
        </div>
      </div>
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
            value={
              saved?.characterId === hero.id
                ? saved
                : {
                    characterId: hero.id,
                    hair: hero.id === "fox" ? "tails" : "short",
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
    </section>
  );
}

