"use client";
import { useState } from "react";
import { HeroModel } from "@/components/CharacterPicker";
import { CharacterPicture } from "@/components/CharacterPicture";
import {
  CHARACTERS,
  CHARACTER_COLORS,
  CHARACTER_ITEMS,
  DEFAULT_LOOK,
  characterName,
  starters,
  heroCost,
  hairstyles,
  outfits,
  type CharacterLook,
} from "@/lib/characters";

export type Profile = { xp: number; coins: number; unlocked: string[] };
export function Progress({ profile: { xp, coins } }: { profile: Profile }) {
  return (
    <div className="hero-progress">
      <div className="line">
        <strong>Level {Math.floor(xp / 100) + 1}</strong>
        <span>{xp} XP</span>
        <strong className="gold ml-auto">● {coins} coins</strong>
      </div>
      <progress value={xp % 100} max={100} aria-label="Level progress" />
      <small>{100 - (xp % 100)} XP to next level</small>
    </div>
  );
}
export function Studio({
  initial = DEFAULT_LOOK,
  profile,
  save,
}: {
  initial?: CharacterLook;
  profile?: Profile;
  save?: (look: CharacterLook, purchase?: string) => Promise<void>;
}) {
  const [look, set] = useState(initial),
    [tab, select] = useState("Heroes"),
    [pending, busy] = useState(false),
    [error, warn] = useState("");
  const owned = (id: string) =>
    starters.some((c) => c.id === id) || profile?.unlocked.includes(id);
  const locked = !owned(look.characterId);
  const name = characterName(look.characterId);
  async function equip() {
    if (!save || pending) return;
    busy(true);
    warn("");
    try {
      await save(look, locked ? look.characterId : undefined);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <section className="hero-studio sheet">
      <div className="studio-stage">
        <div className="picker-stage">
          <HeroModel value={look} />
        </div>
        <h2>{name}</h2>
        <p>Tap for a random move</p>
        {profile && (
          <button
            className="primary"
            disabled={pending || (locked && profile.coins < heroCost)}
            onClick={equip}
          >
            {pending
              ? "Saving…"
              : !locked
                ? "Equip " + name
                : profile.coins < heroCost
                  ? "Earn " + (heroCost - profile.coins) + " more coins"
                  : "Unlock & equip · " + heroCost + " coins"}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="stack">
        <div className="studio-tabs">
          {["Heroes", "Hair", "Outfit", "Gear"].map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => select(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === "Heroes" ? (
          <div className="studio-grid">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                aria-pressed={look.characterId === c.id}
                onClick={() =>
                  set({ ...look, characterId: c.id, color: c.defaultColor })
                }
              >
                <CharacterPicture characterId={c.id} className="w-11 h-11" />
                {c.name}
                {!owned(c.id) && <small className="gold">● {heroCost}</small>}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="studio-options">
              {tab === "Hair"
                ? hairstyles.map((hair) => (
                    <button
                      key={hair}
                      aria-pressed={(look.hair ?? "short") === hair}
                      onClick={() => set({ ...look, hair })}
                    >
                      {hair}
                    </button>
                  ))
                : tab === "Gear"
                  ? CHARACTER_ITEMS.map(({ id: item, label }) => (
                      <button
                        key={item}
                        aria-pressed={look.item === item}
                        onClick={() => set({ ...look, item })}
                      >
                        {label}
                      </button>
                    ))
                  : outfits.map((outfit) => (
                      <button
                        key={outfit}
                        aria-pressed={(look.outfit ?? "hoodie") === outfit}
                        onClick={() => set({ ...look, outfit })}
                      >
                        {outfit === "hoodie" ? "Tunic" : outfit}
                      </button>
                    ))}
            </div>
            {tab === "Outfit" && (
              <>
                <strong>Outfit color</strong>
                <div className="studio-options">
                  {CHARACTER_COLORS.map(({ id: color, hex, label }) => (
                    <button
                      key={color}
                      onClick={() => set({ ...look, color })}
                      aria-pressed={look.color === color}
                    >
                      <span
                        style={{
                          background: hex,
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                        }}
                      />
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <p className="text-sm">
          Each graded answer earns 10 XP and 5 coins. Correct answers earn an
          extra 15 XP and 5 coins. Rewards arrive when the game ends.
        </p>
      </div>
    </section>
  );
}
