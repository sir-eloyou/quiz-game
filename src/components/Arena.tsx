"use client";

import Link from "next/link";
import { readLocalLook } from "@/lib/localLook";
import { useEffect, useState } from "react";
import { CHARACTERS, freeHeroes, type CharacterLook } from "@/lib/characters";
import { HeroModel } from "./CharacterPicker";

export function Arena({ signedIn }: { signedIn: boolean }) {
  const [index, select] = useState(0);
  const [saved, remember] = useState<CharacterLook>();
  useEffect(() => {
    function restore() {
      const look = readLocalLook();
      remember(look);
      select(
        Math.max(
          0,
          CHARACTERS.findIndex((c) => c.id === look?.characterId),
        ),
      );
    }
    restore();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  const hero = CHARACTERS[index];
  const cycle = (n: number) =>
    select((i) => (i + n + CHARACTERS.length) % CHARACTERS.length);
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
        <div className="actions">
          <Link
            href={
              index > 0 && freeHeroes.some((c) => c.id === hero.id)
                ? `/join?hero=${hero.id}`
                : "/join"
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
            Hero studio →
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
              {freeHeroes.some((c) => c.id === hero.id) ? "Tap for a move" : "Class unlock"}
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

