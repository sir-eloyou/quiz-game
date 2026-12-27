"use client";

import { useHeroMove } from "./useHeroMove";
import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { scriptureHero } from "@/lib/scriptureHeroes";
import { CharacterPicture } from "@/components/CharacterPicture";
import {
  starters,
  scriptureHeroes,
  CHARACTER_COLORS,
  CHARACTER_ITEMS,
  characterDefaultColor,
  characterName,
  colorLabel,
  itemLabel,
  type CharacterColorId,
  type CharacterId,
  type CharacterItemId,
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
}: {
  value: CharacterLook;
  close?: boolean;
}) {
  const [canRender3D, setCanRender3D] = useState(false);
  const [failed3d, setFailed3d] = useState(false);
  const [loadedChar, setLoadedChar] = useState<CharacterId | null>(null);

  useEffect(() => {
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
  }, []);

  const handleReady = useCallback((id: CharacterId) => setLoadedChar(id), []);
  const handleError = useCallback(() => setFailed3d(true), []);

  const show3d = canRender3D && !failed3d;
  // The picture shows until the 3D model is ready (or forever if WebGL is not available).
  const showPicture = !show3d || loadedChar !== value.characterId;

  const { move, perform } = useHeroMove(
    value.characterId,
    show3d && showPicture,
  );

  return (
    <button
      type="button"
      className="hero-model"
      data-move={move}
      aria-label={`Random move with ${characterName(value.characterId)}`}
      onClick={perform}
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
        <div className="absolute inset-0">
          <PreviewErrorBoundary onError={handleError}>
            <CharacterPreview3D
              close={close}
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
}: {
  value: CharacterLook;
  onChange: (next: CharacterLook) => void;
}) {
  function setCharacter(characterId: CharacterId) {
    onChange({
      ...value,
      ...(scriptureHero(characterId) ? { item: "none" as const, hair: undefined, outfit: undefined, face: undefined } : {}),
      characterId,
      color: characterDefaultColor(characterId),
    });
  }
  function setColor(color: CharacterColorId) {
    onChange({ ...value, color });
  }
  function setItem(item: CharacterItemId) {
    onChange({ ...value, item });
  }
  function reset() {
    onChange({
      ...value,
      color: characterDefaultColor(value.characterId),
      item: "none",
    });
  }

  const isScripture = Boolean(scriptureHero(value.characterId));
  return (
    <section className="mt-6" aria-label="Pick your character">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-white">
          Pick your character{" "}
          <span className="text-sm font-normal text-white/50">(optional)</span>
        </h2>
        <button
          type="button"
          onClick={reset}
          className="min-h-9 shrink-0 touch-manipulation rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-bold text-white/75 transition hover:bg-white/10 active:scale-95"
        >
          Reset
        </button>
      </div>

      {/* One 3D preview that turns and plays Idle. */}
      <div className="hero-preview mt-3 rounded-3xl border border-white/10 bg-stage-900/60 p-3">
        <div className="picker-stage">
          <HeroModel value={value} />
        </div>
        <p className="text-center font-display text-base font-bold text-white">
          {characterName(value.characterId)}
        </p>
        <p className="mt-0.5 text-center text-xs text-white/50">
          {colorLabel(value.color)} · {itemLabel(value.item)} · Tap for a move
        </p>
      </div>

      {/* Two collections; original starter IDs remain unchanged. */}
      {([{name: "Classic heroes", items: starters}, {name: "Book of Mormon heroes", items: scriptureHeroes}]).map((collection) => <div key={collection.name} className="mt-4">
      <p className="text-sm font-bold text-white/80">{collection.name}</p>
      <div
        className="mt-3 grid grid-cols-4 gap-2"
        role="group"
        aria-label={collection.name}
      >
        {collection.items.map((c) => {
          const selected = c.id === value.characterId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCharacter(c.id)}
              aria-pressed={selected}
              aria-label={`Character ${c.name}`}
              className={`flex min-h-[4.5rem] touch-manipulation flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-2 transition active:scale-95 ${
                selected
                  ? "border-sun-400 bg-sun-400/15"
                  : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
              }`}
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
            </button>
          );
        })}
      </div>

      </div>)}
      {isScripture ? <p className="mt-3 text-sm text-white/70">Book of Mormon collection · Original artistic interpretation. Inspired by {scriptureHero(value.characterId)?.reference}. Signature clothing and props are fixed.</p> : <>
      {/* Outfit color row. */}
      <div className="colors mt-4">
        <p className="text-sm font-bold text-white/80">Outfit color</p>
        <div
          className="mt-2 flex items-center gap-1"
          role="group"
          aria-label="Outfit color"
        >
          {CHARACTER_COLORS.map((c) => {
            const selected = c.id === value.color;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setColor(c.id)}
                aria-pressed={selected}
                aria-label={`Outfit color ${c.label}`}
                className={`grid h-11 min-w-0 flex-1 touch-manipulation place-items-center rounded-full border-2 transition active:scale-90 ${
                  selected ? "border-white" : "border-white/15"
                }`}
              >
                <span
                  className="block h-7 w-7 rounded-full"
                  style={{
                    backgroundColor: c.hex,
                    boxShadow: selected
                      ? "0 0 0 2px rgba(255,255,255,0.35)"
                      : undefined,
                  }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* One item. */}
      <div className="mt-3">
        <p className="text-sm font-bold text-white/80">Item</p>
        <div
          className="mt-2 grid grid-cols-4 gap-2"
          role="group"
          aria-label="Item"
        >
          {CHARACTER_ITEMS.slice(0, 4).map((it) => {
            const selected = it.id === value.item;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setItem(it.id)}
                aria-pressed={selected}
                className={`min-h-11 touch-manipulation rounded-2xl border-2 px-2 py-2 font-display text-sm font-bold transition active:scale-95 ${
                  selected
                    ? "border-sun-400 bg-sun-400/15 text-sun-400"
                    : "border-white/10 bg-white/5 text-white/75 hover:border-white/25 hover:bg-white/10"
                }`}
              >
                {it.label}
              </button>
            );
          })}
        </div>
      </div>
      </>}
    </section>
  );
}

