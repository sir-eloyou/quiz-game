"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SoundName = "start" | "tick" | "reveal" | "correct" | "wrong" | "finish";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Call from a tap or click so the browser lets the game play sounds. */
export function unlockAudio() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.02);
  } catch {
    // Sound is optional.
  }
}

function beep(
  ctx: AudioContext,
  freq: number,
  startAt: number,
  duration: number,
  type: OscillatorType,
  volume: number,
) {
  const t0 = ctx.currentTime + startAt;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playSound(name: SoundName) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    switch (name) {
      case "start":
        beep(ctx, 523, 0, 0.12, "triangle", 0.16);
        beep(ctx, 659, 0.1, 0.12, "triangle", 0.16);
        beep(ctx, 784, 0.2, 0.18, "triangle", 0.16);
        break;
      case "tick":
        beep(ctx, 880, 0, 0.06, "triangle", 0.07);
        break;
      case "reveal":
        beep(ctx, 659, 0, 0.14, "triangle", 0.14);
        beep(ctx, 880, 0.12, 0.22, "triangle", 0.14);
        break;
      case "correct":
        beep(ctx, 523, 0, 0.12, "triangle", 0.16);
        beep(ctx, 659, 0.1, 0.12, "triangle", 0.16);
        beep(ctx, 784, 0.2, 0.12, "triangle", 0.16);
        beep(ctx, 1047, 0.3, 0.3, "triangle", 0.16);
        break;
      case "wrong":
        beep(ctx, 220, 0, 0.18, "sawtooth", 0.07);
        beep(ctx, 165, 0.16, 0.28, "sawtooth", 0.07);
        break;
      case "finish":
        beep(ctx, 523, 0, 0.12, "triangle", 0.16);
        beep(ctx, 659, 0.12, 0.12, "triangle", 0.16);
        beep(ctx, 784, 0.24, 0.12, "triangle", 0.16);
        beep(ctx, 1047, 0.36, 0.4, "triangle", 0.16);
        break;
    }
  } catch {
    // Sound is optional.
  }
}

const STORAGE_KEY = "quiz-sound";

export function useQuizSounds() {
  const [enabled, setEnabled] = useState(true);
  const enabledRef = useRef(true);

  useEffect(() => {
    try {
      const off = localStorage.getItem(STORAGE_KEY) === "off";
      enabledRef.current = !off;
      setEnabled(!off);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const play = useCallback((name: SoundName) => {
    if (enabledRef.current) playSound(name);
  }, []);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      enabledRef.current = next;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
      } catch {
        // Ignore storage errors.
      }
      if (next) {
        unlockAudio();
        playSound("reveal");
      }
      return next;
    });
  }, []);

  return { enabled, toggle, play };
}
