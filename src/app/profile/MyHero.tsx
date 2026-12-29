"use client";
import { useEffect, useState } from "react";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { characterName, DEFAULT_LOOK } from "@/lib/characters";
import { readLocalLook } from "@/lib/localLook";

export function MyHero() {
  const [look, setLook] = useState(DEFAULT_LOOK);
  useEffect(() => {
    setLook(readLocalLook() ?? DEFAULT_LOOK);
  }, []);
  return (
    <section className="banner profile-hero">
      <div>
        <small>MY HERO · THIS DEVICE</small>
        <h2>{characterName(look.characterId)}</h2>
        <p>Your home preview is separate from your classroom equipment.</p>
        <a href="/heroes">Customize hero →</a>
      </div>
      <CharacterAvatar {...look} size={140} turn />
    </section>
  );
}
