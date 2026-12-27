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
// Original short non-musical applause: seeded noise claps prepared locally.
// No audio fetch, 3rd-party service or persistent recording.
function applauseBuffer(context: AudioContext) {
  const rate=context.sampleRate,length=Math.round(rate*2.1);
  const audio=context.createBuffer(1,length,rate),data=audio.getChannelData(0);
  let seed=0x9e3779b9;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let k=0;k<45;k++){
    const start=Math.floor(random()*rate*1.9),duration=Math.floor(rate*(.045+random()*.075));
    const amp=.10+random()*.10;
    let smooth=0;
    for(let n=0;n<duration&&start+n<length;n++){
      const noise=random()*2-1;smooth=.78*smooth+.22*noise;
      const env=Math.min(1,n/(rate*.003))*Math.exp(-n/(rate*.019));
      const crowd=Math.min(1,(length-start-n)/(rate*.18));
      data[start+n]+=amp*(noise-smooth)*env*crowd;
    }
  }
  for(let i=0;i<length;i++)data[i]=Math.max(-.8,Math.min(.8,data[i]));
  return audio;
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
    ctx ??= new AudioContext();
    void ctx.resume().catch(() => {});
  } catch {}
}
function stopEffects() {
  for (const source of active) source.stop();
  active.clear();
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
    if (!on.current || document.hidden) return;
    if (name==="applause" && ctx?.state!=="running") return;
    unlockAudio();
    if (!ctx) return;
    try {
      const sound = await buffer(
        name === "start" || name === "reveal" ? "correct" : name,
      );
      if (!on.current || ctx.state !== "running") return;
      const src = ctx.createBufferSource(),
        gain = ctx.createGain();
      gain.gain.value = name === "tick" ? 0.25 : name==="applause" ? 0.45 : 0.63;
      src.buffer = sound;
      src.connect(gain).connect(ctx.destination);
      active.add(src);
      src.onended = () => active.delete(src);
      src.start();
    } catch {}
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
