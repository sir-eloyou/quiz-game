"use client";

import { useHeroMove } from "./useHeroMove";
import {useDataSaver,isDataSaverEnabled} from "@/lib/dataSaver";
import { useHeroVoice } from "./useHeroVoice";
import { HeroVoiceCaption } from "./HeroVoiceCaption";
import {
  Component,
  useCallback,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { scriptureHeroMotion } from "@/lib/scriptureHeroMotion";
import { scriptureHero, type HeroCategory } from "@/lib/scriptureHeroes";
import { HeroCategoryTabs } from "./HeroCategoryTabs";
import { CharacterPicture } from "@/components/CharacterPicture";
import { startHeroRender, selectHeroRender, failHeroRender, readyHeroRender, retryHeroRender } from "@/lib/heroRenderAttempt";
import {
  heroesForCategory,
  characterCategory,
  CHARACTER_ITEMS,
  CHARACTER_COLORS,
  scriptureItems,
  characterDefaultColor,
  characterName,
  colorLabel,
  itemLabel,
  type CharacterId,
  type CharacterLook,
} from "@/lib/characters";

// The 3D preview is loaded only in the browser, and only after a WebGL check passes.
const CharacterPreview3D = dynamic(
  () => import("@/components/CharacterPreview3D"),
  { ssr: false, loading: () => null },
);

class PreviewErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function HeroModel({
  value,
  close = false,
  onTap,
  tapLabel,
  describedBy,
  voice,
}: {
  value: CharacterLook;
  close?: boolean;
  onTap?: () => void;
  tapLabel?: string;
  describedBy?: string;
  voice?: React.RefObject<(() => number) | null>;
}) {
  const saver=useDataSaver();
  const [canRender3D, setCanRender3D] = useState(false);
  const [savedAttempt, setAttempt] = useState(() => startHeroRender(value.characterId, saver));
  // Reset before rendering children, not in a parent effect that could race
  // the new model's onReady. Keep a healthy Canvas mounted on hero changes.
  const attempt = selectHeroRender(savedAttempt, value.characterId, saver);
  if (attempt !== savedAttempt) setAttempt(attempt);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if(saver||isDataSaverEnabled()){setCanRender3D(false);return;}
    let ok = false;
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2");
      ok = Boolean(gl);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      ok = false;
    }
    setCanRender3D(ok);
  }, [saver]);

  const generation = attempt.generation;
  const handleReady = useCallback((id: CharacterId) => setAttempt(previous => readyHeroRender(previous, generation, id)), [generation]);
  const handleError = useCallback(() => setAttempt(previous => failHeroRender(previous, generation)), [generation]);

  const show3d = !saver && canRender3D && !attempt.failed;
  // Keep an illustration until the current generation really is ready.
  const showPicture = !show3d || !attempt.ready;
  useEffect(() => {
    const preview = previewRef.current;
    if (!show3d || !preview) return;
    // Browser WebGL context loss does not necessarily reach React's ErrorBoundary.
    const onContextLost = (event: Event) => { event.preventDefault(); handleError(); };
    preview.addEventListener("webglcontextlost", onContextLost, true);
    return () => preview.removeEventListener("webglcontextlost", onContextLost, true);
  }, [show3d, handleError]);

  const { move, perform } = useHeroMove(
    value.characterId,
    show3d && showPicture,
  );

  return (
    <button
      type="button"
      className="hero-model"
      data-move={move}
      data-renderer={showPicture ? "illustration" : "3d"}
      aria-label={tapLabel ?? `Random move with ${characterName(value.characterId)}`}
      aria-describedby={describedBy}
      onClick={()=>{
        // Retry once on a deliberate tap; never auto-loop after a GPU failure.
        if (canRender3D && attempt.failed && !saver) setAttempt(retryHeroRender);
        perform();onTap?.();
      }}
    >
      {showPicture ? (
        <div
          key={move}
          className={`absolute inset-0 grid place-items-center ${move === "Idle" ? "" : "hop"}`}
        >
          <CharacterPicture
            characterId={value.characterId}
            color={value.color}
            face={value.face}
            rewards={value.rewards}
            hair={value.hair}
            outfit={value.outfit}
            clip={move}
            item={value.item}
            className="h-4/5 w-4/5"
          />
        </div>
      ) : null}
      {show3d ? (
        <div ref={previewRef} className="absolute inset-0">
          <PreviewErrorBoundary onError={handleError}>
            <CharacterPreview3D
              close={close}
              voice={voice}
              look={value}
              move={move}
              onReady={handleReady}
            />
          </PreviewErrorBoundary>
        </div>
      ) : null}
    </button>
  );
}

export function CharacterPicker({
  value,
  onChange,
  compact = false,
  matchIdentityOnly=false,
  publicVariants=false,
  allowedHeroIds,
  mainHeroId,
  onRandom,
  randomSelected=false,
}: {
  value: CharacterLook;
  matchIdentityOnly?:boolean;
  publicVariants?:boolean;
  allowedHeroIds?:readonly CharacterId[];
  mainHeroId?:CharacterId;
  onRandom?:()=>void;
  randomSelected?:boolean;
  onChange: (next: CharacterLook) => void;
  compact?: boolean;
}) {
  const [category,setCategory]=useState<HeroCategory>(characterCategory(value.characterId));
  useEffect(()=>{setCategory(characterCategory(value.characterId))},[value.characterId]);
  function setCharacter(characterId: CharacterId) {
    onChange({
      ...value,
      ...(scriptureHero(characterId) ? { item: "none" as const, hair: undefined, outfit: undefined, face: undefined } : {}),
      characterId,
      color: characterDefaultColor(characterId),
    });
  }
  function reset() {
    onChange({
      ...value,
      color: characterDefaultColor(value.characterId),
      ...(scriptureHero(value.characterId)?{hair:undefined,outfit:undefined,face:undefined}:{}),
      item: "none",
    });
  }

  const isScripture = Boolean(scriptureHero(value.characterId));
  const voice=useHeroVoice(value.characterId);
  return (
    <section className="mt-6" aria-label="Pick your character">
      {!onRandom&&<div className="flex items-center justify-between gap-2">
        {!compact&&<h2 className="font-display text-lg font-semibold text-white">
          Pick your character{" "}
          <span className="text-sm font-normal text-white/50">(optional)</span>
        </h2>}
        {compact&&<span className="text-sm font-bold text-white/75">Customize your look</span>}
        <button
          type="button"
          onClick={reset}
          className="min-h-9 shrink-0 touch-manipulation rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-bold text-white/75 transition hover:bg-white/10 active:scale-95"
        >
          Reset
        </button>
      </div>}

      {/* Four categories; Classic guest choices retain their existing starter entitlement. */}
      <div className="hero-categories mt-4">
      <div className="hero-category-heading">
       <h3 className="font-display text-lg font-bold text-white">Heroes</h3>
       {onRandom&&<button type="button" className="hero-random-action" aria-pressed={randomSelected}
        onClick={onRandom} aria-label="Random hero" title="Pick another random hero">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
         <path d="M3 6h3c5 0 6 12 11 12h4m-4-4 4 4-4 4M3 18h3c2 0 3-2 4-4m4-6c1-1 2-2 4-2h3m-4-4 4 4-4 4"/>
        </svg>
        Random hero
       </button>}
      </div>
      <HeroCategoryTabs category={category} onChange={setCategory}/>
      </div>
      {/* One 3D preview that turns and plays Idle. */}
      <div className="hero-preview mt-3 rounded-3xl border border-white/10 bg-stage-900/60 p-3">
        <div className="picker-stage">
          <HeroModel voice={voice.mouth} value={value} />
        </div>
        <p className="text-center font-display text-base font-bold text-white">
          {characterName(value.characterId)}
        </p>
        <p className="mt-0.5 text-center text-xs text-white/50">
          {colorLabel(value.color)} · {isScripture ? scriptureItems.find(i=>i.id===value.item)?.label??"None" : itemLabel(value.item)} · {scriptureHeroMotion(value.characterId)?.[0] ?? "Tap for a move"}
        </p>
        <HeroVoiceCaption voice={voice}/>
      </div>

      <div
        className="hero-roster mt-3 grid grid-cols-4 gap-2"
        role="group"
        aria-label={category}
      >
        {heroesForCategory(category,!matchIdentityOnly,publicVariants).filter(c=>!allowedHeroIds||allowedHeroIds.includes(c.id)).map((c) => {
          const selected = !randomSelected && c.id === value.characterId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCharacter(c.id)}
              aria-pressed={selected}
              aria-label={`Character ${c.name}`}
              aria-description={c.id===mainHeroId?"Current Main Hero":undefined}
              className="hero-tile flex touch-manipulation flex-col items-center justify-center gap-0.5"
            >
              <CharacterPicture
                characterId={c.id}
                className="h-10 w-10"
                title={c.name}
              />
              <span
                className={`font-display text-[11px] leading-none font-bold ${selected ? "text-sun-400" : "text-white/75"}`}
              >
                {c.name}
              </span>
              {c.id===mainHeroId&&<span className="match-main-badge" aria-hidden="true">Main</span>}
            </button>
          );
        })}
      </div>
      {!matchIdentityOnly&&(isScripture ? <div className="hero-customization mt-3 space-y-3"><p className="text-sm text-white/70">{scriptureHero(value.characterId)?.category} · {scriptureHero(value.characterId)?.trait}. Signature prop stays with the hero.</p><h3 className="hero-customization-label">Outfit color</h3><div role="group" aria-label="Outfit color" className="hero-palette">{CHARACTER_COLORS.map(c=><button key={c.id} type="button" aria-label={"Outfit color "+c.label} aria-pressed={value.color===c.id} className="hero-color-swatch" onClick={()=>onChange({...value,color:c.id})}><span aria-hidden="true" className="h-6 w-6 rounded-full" style={{background:c.hex}}/><span>{c.label}</span></button>)}</div><h3 className="hero-customization-label">Accessories</h3><div role="group" aria-label="Accessories" className="hero-accessories">{scriptureItems.map(it=><button key={it.id} type="button" aria-pressed={value.item===it.id} className="rounded-lg border border-white/20 px-3 py-2" onClick={()=>onChange({...value,item:it.id})}>{it.label}</button>)}</div><a href="/heroes" className="text-sm text-sun-400 underline">Customize face, hair and layers in Heroes</a></div> : <div className="hero-customization mt-3 space-y-3"><h3 className="hero-customization-label">Outfit color</h3><div role="group" aria-label="Outfit color" className="hero-palette">{CHARACTER_COLORS.map(c=><button key={c.id} type="button" aria-label={"Outfit color "+c.label} aria-pressed={value.color===c.id} className="hero-color-swatch" onClick={()=>onChange({...value,color:c.id})}><span aria-hidden="true" className="h-6 w-6 rounded-full" style={{background:c.hex}}/><span>{c.label}</span></button>)}</div><h3 className="hero-customization-label">Gear</h3><div role="group" aria-label="Item" className="hero-accessories">{CHARACTER_ITEMS.slice(0,4).map(it=><button key={it.id} type="button" aria-pressed={value.item===it.id} className="rounded-lg border border-white/20 px-3 py-2" onClick={()=>onChange({...value,item:it.id})}>{it.label}</button>)}</div></div>)}
    </section>
  );
}

