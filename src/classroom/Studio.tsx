"use client";
import { useState, useEffect, useId } from "react";
import { scriptureHeroMotion } from "@/lib/scriptureHeroMotion";
import { scriptureHero, type HeroCategory } from "@/lib/scriptureHeroes";
import { HeroCategoryTabs } from "@/components/HeroCategoryTabs";
import { readLocalLook, saveLocalLook } from "@/lib/localLook";
import { faceCode, features, presets } from "@/lib/faces";
import { HeroModel } from "@/components/CharacterPicker";
import { useHeroVoice } from "@/components/useHeroVoice";
import { HeroVoiceCaption } from "@/components/HeroVoiceCaption";
import { CharacterPicture } from "@/components/CharacterPicture";
import {
  heroesForCategory,
  characterCategory,
  CHARACTER_COLORS,
  CHARACTER_ITEMS,
  scriptureItems,
  scriptureHairLabels,
  scriptureOutfitLabels,
  DEFAULT_LOOK,
  characterName,
  freeHeroes,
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
  allowPurchases=true,
}: {
  initial?: CharacterLook;
  profile?: Profile;
  save?: (look: CharacterLook, purchase?: string) => Promise<void>;
  allowPurchases?:boolean;
}) {
  const [look, set] = useState(initial),
    [tab, select] = useState("Heroes"),
    [pending, busy] = useState(false),
    [error, warn] = useState("");
  const [stored, remember] = useState("");
  const [category,setCategory]=useState<HeroCategory>(characterCategory(initial.characterId));
  useEffect(()=>{setCategory(characterCategory(look.characterId))},[look.characterId]);

  const code = faceCode(look.characterId, look.face);
  useEffect(() => {
    if (save || profile) return;
    const restored = readLocalLook();
    if (restored) {
      set(restored);
      remember(JSON.stringify(restored));
    }
  }, [save, profile]);
  function saveLocal() {
    try {
      const raw = JSON.stringify(look);
      saveLocalLook(look);
      remember(raw);
      warn("");
    } catch {
      warn("Enable browser storage to save on this device.");
    }
  }
  const owned = (id: string) =>
    freeHeroes.some((c) => c.id === id) || profile?.unlocked.includes(id);
  const locked = !owned(look.characterId);
  const name = characterName(look.characterId);
  const scripture = scriptureHero(look.characterId);
  const voice=useHeroVoice(look.characterId);
  const tapHintId = useId();
  const motion = scriptureHeroMotion(look.characterId);
  async function equip() {
    if (!save || pending || (locked&&!allowPurchases)) return;
    busy(true);
    warn("");
    try {
      await save(
        { ...look, rewards: undefined },
        locked ? look.characterId : undefined,
      );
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
          <HeroModel voice={voice.mouth} value={look} close={tab === "Face"} onTap={voice.play} describedBy={tapHintId} />
        </div>
        <h2>{name}</h2>
        <p id={tapHintId} className="studio-tap-hint">{motion ? `Tap to ${motion[0].toLowerCase()} & hear voice` : "Tap to move & hear voice"}</p>
        <HeroVoiceCaption voice={voice} controls={false} compact/>
        <details className="studio-hero-details" key={look.characterId}>
          <summary>Details</summary>
          <div className="studio-hero-detail-content">
            {scripture && <strong>{scripture.trait}</strong>}
            <p>{voice.line.kind === "Inspired reflection" || voice.line.kind === "Original hero encouragement" ? voice.line.text : <q>{voice.line.text}</q>}</p>
            <small>{voice.line.kind}{voice.line.reference && <> · <a href={voice.line.source} target="_blank" rel="noreferrer">{voice.line.reference}</a></>}</small>
            {scripture && <>
              <p>Original artistic interpretation · <a href={scripture.source} target="_blank" rel="noreferrer">{scripture.reference}</a></p>
              <p>Signature prop stays with this hero.</p>
              <button type="button" onClick={()=>set({...look,color:scripture.defaultColor,item:"none",hair:undefined,outfit:undefined,face:undefined})}>Reset signature look</button>
            </>}
          </div>
        </details>
        {!profile && !save && (
          <button
            className="primary"
            onClick={saveLocal}
            disabled={stored === JSON.stringify(look)}
          >
            {stored === JSON.stringify(look)
              ? "Saved to home on this device"
              : "Save to home on this device"}
          </button>
        )}
        {profile && (
          <button
            className="primary"
            disabled={pending || (locked && (!allowPurchases||profile.coins < heroCost))}
            onClick={equip}
          >
            {pending
              ? "Saving…"
              : !locked
                ? "Equip " + name
                : !allowPurchases
                  ? "Choose an unlocked hero"
                  : profile.coins < heroCost
                  ? "Earn " + (heroCost - profile.coins) + " more coins"
                  : "Unlock & equip · " + heroCost + " coins"}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="stack">
        <div className="studio-tabs">
          {["Heroes", "Face", "Hair", "Outfit", "Gear"].map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => select(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === "Heroes" ? (
          <div className="stack">
          <h3>Heroes</h3>
          <HeroCategoryTabs category={category} onChange={setCategory} />
          <div className="stack">
          <div className="studio-grid" role="group" aria-label={category}>
            {heroesForCategory(category).map((c) => (
              <button
                key={c.id}
                type="button"
                className="hero-tile"
                aria-pressed={look.characterId === c.id}
                onClick={() =>
                  set({
                    ...look,
                    ...(scriptureHero(c.id) ? { item: "none" as const, hair: undefined, outfit: undefined, face: undefined } : {}),
                    characterId: c.id,
                    color: c.defaultColor,
                    face: c.id === look.characterId ? look.face : undefined,
                  })
                }
              >
                <CharacterPicture characterId={c.id} className="w-11 h-11" />
                {c.name}
                {scriptureHero(c.id) && <small>{scriptureHero(c.id)?.trait}</small>}
                {!owned(c.id) && <small className="gold">● {heroCost}</small>}
              </button>
            ))}
          </div></div>
          </div>
        ) : tab === "Face" ? (
          <section className="face-panel stack" aria-label="Face editor">
            <div className="line">
              <h2 className="grow">Face presets</h2>
              <button onClick={() => set({ ...look, face: undefined })}>
                Reset face
              </button>
            </div>
            <div className="face-presets">
              {Object.entries(presets).map(([title, face]) => (
                <button
                  key={title}
                  aria-label={title}
                  aria-pressed={code === face}
                  onClick={() => set({ ...look, face })}
                >
                  <span aria-hidden="true">
                    <CharacterPicture
                      {...look}
                      face={face}
                      item="none"
                      className="size-12"
                    />
                  </span>
                  {title}
                </button>
              ))}
            </div>
            <div className="face-fields">
              {features.map(([label, ...opts], i) => (
                <label key={label}>
                  {label}
                  <select
                    aria-label={label}
                    value={code[i]}
                    onChange={(e) =>
                      set({
                        ...look,
                        face:
                          code.slice(0, i) + e.target.value + code.slice(i + 1),
                      })
                    }
                  >
                    {opts.map((option, j) => (
                      <option key={option} value={j}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <small aria-live="polite">
              {name} ·{" "}
              {features
                .map((items, i) => items[Number(code[i]) + 1])
                .join(" · ")}
            </small>
          </section>
        ) : (
          <>
            <div className="studio-options">
              {tab === "Hair"
                ? <>{scripture && <button aria-pressed={!look.hair} onClick={()=>set({...look,hair:undefined})}>Signature hair</button>}{hairstyles.map((hair) => (
                    <button
                      key={hair}
                      aria-pressed={scripture ? look.hair === hair : (look.hair ?? "short") === hair}
                      onClick={() => set({ ...look, hair })}
                    >
                      {scripture ? scriptureHairLabels[hair] : hair}
                    </button>
                  ))}</>
                : tab === "Gear"
                  ? (scripture ? scriptureItems : CHARACTER_ITEMS).map(({ id: item, label }) => (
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
                        {scripture ? scriptureOutfitLabels[outfit] : outfit === "hoodie" ? "Tunic" : outfit}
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
        {profile && (
          <p className="text-sm">
            Each graded answer earns 10 XP and 5 coins. Correct answers earn an
            extra 15 XP and 5 coins. Rewards arrive when the game ends.
          </p>
        )}
      </div>
    </section>
  );
}

