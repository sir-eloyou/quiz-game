"use client";
import { useEffect, useState } from "react";
import { HeroModel } from "@/components/CharacterPicker";
import { useHeroVoice } from "@/components/useHeroVoice";
import { characterName, DEFAULT_LOOK } from "@/lib/characters";
import { readLocalLook } from "@/lib/localLook";
import { LinkedClassHero } from "@/components/LinkedClassHero";
import type { LinkedClassHeroState } from "@/classroom/useLinkedClassHero";

export function MyHero({linked}:{linked:LinkedClassHeroState}) {
  const [look, setLook] = useState(DEFAULT_LOOK);
  useEffect(() => {
    const refresh = () => setLook(readLocalLook() ?? DEFAULT_LOOK);
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const name = characterName(look.characterId);
  const voice = useHeroVoice(look.characterId);
  const speaking = voice.status === "speaking";
  if(linked.status!=="guest"&&linked.status!=="none")return <section className="pf-hero pf-linked-hero"><LinkedClassHero state={linked} profile/></section>;
  return (
    <section className="pf-hero">
      <div>
        <span className="pf-tag">Home hero · This device</span>
        <h2>{name}</h2>
      </div>
      <div className="pf-stage">
        <HeroModel
          value={look}
          voice={voice.mouth}
          onTap={speaking ? voice.stop : voice.play}
          tapLabel={
            speaking
              ? "Stop voice"
              : voice.effects
                ? "Hear " + name + " and see a random move"
                : "Random move with " + name
          }
        />
      </div>
      <div className="pf-caption" role="status">
        {speaking
          ? (voice.greeting ?? voice.line.text)
          : !voice.effects
            ? "Tap for a move · Effects off"
            : voice.status === "unavailable"
              ? "Voice unavailable · Tap to retry"
              : "Tap to hear " + name + " and see a move"}
      </div>
      <a className="pf-action" href="/heroes">
        Customize hero →
      </a>
      <p>Changes your home preview only. Class equipment stays separate.</p>
    </section>
  );
}
