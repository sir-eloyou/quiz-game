"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { heroLine } from "@/lib/heroLines";
import { voices } from "@/lib/heroVoices";
import type { CharacterId } from "@/lib/characters";
import { scriptureHero, SCRIPTURE_HEROES } from "@/lib/scriptureHeroes";

type VoiceStatus = "ready" | "speaking" | "muted" | "unavailable";
let fallbackEffects = true;
let active: { owner: symbol; stop: () => void } | undefined;

function cancel(owner?: symbol) {
  if (owner && active?.owner !== owner) return;
  const current = active;
  active = undefined;
  current?.stop();
}

function effectsOn() {
  try {
    return (
      (localStorage.getItem("quiz-sound") ??
        (fallbackEffects ? "on" : "off")) !== "off"
    );
  } catch {
    return fallbackEffects;
  }
}

export function useHeroVoice(id: CharacterId) {
  const owner = useRef(Symbol("hero-voice"));
  const mouth = useRef<(() => number) | null>(null);
  const [effects, setEffects] = useState(true);
  const [revealed, setRevealed] = useState<CharacterId | null>(null);
  const [status, setStatus] = useState<VoiceStatus>("ready");
  const line = heroLine(id);
  const recording = voices[id];

  useEffect(() => {
    const current = owner.current;
    const sync = (event?: Event) => {
      if (
        event instanceof CustomEvent &&
        typeof event.detail?.effects === "boolean"
      )
        fallbackEffects = event.detail.effects;
      const enabled = effectsOn();
      setEffects(enabled);
      if (!enabled) {
        cancel(current);
        setStatus("muted");
      }
    };
    const leave = () => cancel(current);
    const hide = () => {
      if (document.hidden) leave();
    };
    try {
      window.speechSynthesis?.getVoices();
    } catch {}
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("quiz-audio-settings", sync);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      leave();
      window.removeEventListener("storage", sync);
      window.removeEventListener("quiz-audio-settings", sync);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  useEffect(() => {
    const current = owner.current;
    setRevealed(null);
    setStatus(effectsOn() ? "ready" : "muted");
    return () => cancel(current);
  }, [id]);

  const play = useCallback(() => {
    cancel();
    setRevealed(id);
    const enabled = effectsOn();
    setEffects(enabled);
    if (!enabled) return setStatus("muted");
    if (document.hidden) return setStatus("ready");

    let timer: ReturnType<typeof setTimeout> | undefined;
    let release = () => {};
    const session = {
      owner: owner.current,
      stop() {
        clearTimeout(timer);
        mouth.current = null;
        release();
        setStatus("ready");
      },
    };
    const finish = (next: VoiceStatus) => {
      if (active !== session) return;
      clearTimeout(timer);
      active = undefined;
      mouth.current = null;
      setStatus(next);
    };
    active = session;
    setStatus("speaking");

    // Retain device speech for unrecorded lines and network/decoder failures.
    const speak = () => {
      if (active !== session) return;
      clearTimeout(timer);
      release();
      mouth.current = null;
      try {
        const synth = window.speechSynthesis;
        if (!synth || typeof SpeechSynthesisUtterance === "undefined")
          return finish("unavailable");
        const local = synth
          .getVoices()
          .filter(
            (v) => v.localService && v.lang.toLowerCase().startsWith("en"),
          );
        // Assign an English voice consistently across page visits, using only
        // installed voices. Device inventories vary, including zero voices.
        const group = scriptureHero(id)?.gender;
        const roster = SCRIPTURE_HEROES.filter(
          (hero) => hero.gender === group && !voices[hero.id],
        );
        const index = Math.max(
          0,
          roster.findIndex((hero) => hero.id === id),
        );
        const matches = local.filter((v) =>
          group === "female"
            ? /\bfemale\b|samantha|victoria|zira|hazel|karen|moira|susan|aria|jenny|serena/i.test(
                v.name,
              )
            : /\bmale\b|david|george|daniel|alex|aaron|mark|james|fred|guy/i.test(
                v.name,
              ),
        );
        const choices = (matches.length ? matches : local).sort((a, b) =>
          a.name.localeCompare(b.name),
        );
        const voice = choices[index % Math.max(1, choices.length)];
        const utterance = new SpeechSynthesisUtterance(
          recording?.line ?? line.text,
        );
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang ?? "en-US";
        const variation = index % 5;
        utterance.rate = 0.9 + 0.025 * variation;
        utterance.pitch =
          (group === "female" ? 1.02 : 0.88) + 0.03 * ((index * 3) % 7);
        utterance.volume = 0.88;
        release = () => {
          try {
            synth.cancel();
          } catch {}
        };
        utterance.onstart = () => {
          if (active !== session) return;
          clearTimeout(timer);
          const start = performance.now();
          mouth.current = () =>
            0.72 * Math.abs(Math.sin((performance.now() - start) * 0.014));
        };
        utterance.onend = () => finish("ready");
        utterance.onerror = () => finish("unavailable");
        timer = setTimeout(() => {
          if (active === session) {
            cancel();
            setStatus("unavailable");
          }
        }, 5000);
        synth.resume?.();
        synth.speak(utterance);
      } catch {
        finish("unavailable");
      }
    };
    if (!recording) return speak();
    try {
      const audio = new Audio("/audio/voices/" + id + ".mp3");
      release = () => {
        audio.onplaying = audio.onended = audio.onerror = null;
        audio.pause();
      };
      audio.onplaying = () => {
        if (active !== session) return;
        clearTimeout(timer);
        mouth.current = () =>
          Number(recording.mouth[Math.floor(audio.currentTime * 25)] ?? 0) / 9;
      };
      audio.onended = () => finish("ready");
      audio.onerror = speak;
      timer = setTimeout(speak, 6000);
      audio.play().catch(() => {
        if (audio.onplaying) speak();
      });
    } catch {
      speak();
    }
  }, [id, line.text, recording]);
  const stop = useCallback(() => cancel(owner.current), []);
  return {
    line,
    play,
    stop,
    status,
    effects,
    mouth,
    greeting: recording?.line,
    revealed: revealed === id,
  };
}
export type HeroVoice = ReturnType<typeof useHeroVoice>;
