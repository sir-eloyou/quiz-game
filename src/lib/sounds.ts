"use client";
import { useEffect, useState, useRef, useCallback } from "react";
export type SoundName =
  | "boss"
  | "tug"
  | "rise"
  | "start"
  | "reveal"
  | "correct"
  | "wrong"
  | "finish"
  | "applause"
  | "tick";
let ctx: AudioContext | undefined;
const cache = new Map<string, Promise<AudioBuffer>>();
const active = new Set<AudioBufferSourceNode>();
let applauseSource:AudioBufferSourceNode|undefined;
import {crowdApplause,APPLAUSE_SECONDS} from "./crowdApplause";
export type PlaybackStatus="played"|"muted"|"blocked";
function applauseBuffer(context:AudioContext){
  const [left,right]=crowdApplause(context.sampleRate);
  const audio=context.createBuffer(2,Math.round(context.sampleRate*APPLAUSE_SECONDS),context.sampleRate);
  audio.getChannelData(0).set(left);audio.getChannelData(1).set(right);return audio;
}
function buffer(name: string) {
  if (!cache.has(name)) {
    const context = ctx!;
    cache.set(
      name,
      name==="applause"?Promise.resolve(applauseBuffer(context)):fetch("/audio/" + name + ".mp3")
        .then((r) => r.arrayBuffer())
        .then((a) => context.decodeAudioData(a))
        .catch((e) => {
          cache.delete(name);
          throw e;
        }),
    );
  }
  return cache.get(name)!;
}
export function unlockAudio() {
  try {
    if(!ctx||ctx.state==="closed"){ctx=new AudioContext();cache.clear();}
    void ctx.resume().catch(() => {});
  } catch {}
}
function stopEffects() {
  for (const source of active) source.stop();
  active.clear();applauseSource=undefined;
}
export function useQuizSounds() {
  const [enabled, set] = useState(true),
    on = useRef(true);
  useEffect(() => {
    try {
      on.current = localStorage.getItem("quiz-sound") !== "off";
      set(on.current);
    } catch {}
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      stopEffects();
    };
  }, []);
  const play = useCallback(async (name: SoundName) => {
    if (!on.current) return "muted" as PlaybackStatus;
    if (document.hidden) return "blocked" as PlaybackStatus;
    unlockAudio();
    if (!ctx) return "blocked" as PlaybackStatus;
    if(name==="applause"&&ctx.state!=="running"){
      // Try resume inside the user gesture. A suspended context may wait
      // indefinitely for permission, so do not let automatic applause hang.
      await Promise.race([ctx.resume().catch(()=>{}),new Promise<void>(r=>setTimeout(r,850))]);
    }
    try {
      const sound = await buffer(
        name === "start" || name === "reveal" ? "correct" : name,
      );
      if(!on.current)return "muted" as PlaybackStatus;
      if(ctx.state!=="running"||document.hidden)return "blocked" as PlaybackStatus;
      const src = ctx.createBufferSource(),
        gain = ctx.createGain();
      gain.gain.value = name === "tick" ? 0.25 : name==="applause" ? 0.72 : 0.63;
      if(name==="applause"){
        if(applauseSource){try{applauseSource.stop();}catch{}active.delete(applauseSource);}
        applauseSource=src;
      }
      src.buffer = sound;
      src.connect(gain).connect(ctx.destination);
      active.add(src);
      src.onended = () => {active.delete(src);if(applauseSource===src)applauseSource=undefined;};
      src.start();return "played" as PlaybackStatus;
    } catch {return "blocked" as PlaybackStatus;}
  }, []);
  const toggle = useCallback(() => {
    on.current = !on.current;
    set(on.current);
    try {
      localStorage.setItem("quiz-sound", on.current ? "on" : "off");
    } catch {}
    window.dispatchEvent(new CustomEvent("quiz-audio-settings",{detail:{effects:on.current}}));
    if (on.current) void play("correct");
    else stopEffects();
  }, [play]);
  return { enabled, toggle, play };
}
export function useMusic(quiet: boolean, finished: boolean, urgency = 0) {
  const track = useRef<AudioBufferSourceNode | null>(null);
  const [music, set] = useState(false);
  const gain = useRef<GainNode | null>(null);
  useEffect(() => {
    try {
      set(localStorage.getItem("quiz-music") === "on");
    } catch {}
  }, []);
  useEffect(() => {
    if (!music || finished) return;
    let disposed = false,
      source: AudioBufferSourceNode | undefined;
    function start() {
      if (document.hidden) {
        if (source?.buffer) source.stop();
        source = undefined;
        return;
      }
      unlockAudio();
      if (!ctx || source) return;
      const context = ctx;
      gain.current = context.createGain();
      gain.current.gain.value = 0.14;
      const node = (source = context.createBufferSource());
      node.loop = true;
      track.current = node;
      node.connect(gain.current).connect(context.destination);
      buffer("loop")
        .then((sound) => {
          if (!disposed && node === source) {
            node.buffer = sound;
            node.start();
          }
        })
        .catch(() => set(false));
    }
    start();
    window.addEventListener("pointerdown", start);
    document.addEventListener("visibilitychange", start);
    return () => {
      disposed = true;
      if (source?.buffer) source.stop();
      gain.current = null;
      track.current = null;
      window.removeEventListener("pointerdown", start);
      document.removeEventListener("visibilitychange", start);
    };
  }, [music, finished]);
  useEffect(() => {
    if (ctx && track.current)
      track.current.playbackRate.setTargetAtTime(
        1 + 0.22 * urgency,
        ctx.currentTime,
        0.2,
      );
    if (gain.current && ctx)
      gain.current.gain.setTargetAtTime(
        quiet ? 0.055 : 0.19,
        ctx.currentTime,
        0.18,
      );
  }, [quiet, music, finished, urgency]);
  return {
    music,
    toggleMusic: () => {
      unlockAudio();
      set(!music);
      try {
        localStorage.setItem("quiz-music", music ? "off" : "on");
      } catch {}
    },
  };
}
