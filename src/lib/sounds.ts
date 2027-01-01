"use client";
import { useEffect, useState, useRef, useCallback } from "react";

// Effects and backing tracks have independent settings, including at the podium.
const levels = {
  boss: 0.72,
  tug: 0.73,
  rise: 0.77,
  start: 0.7,
  reveal: 0.72,
  correct: 0.72,
  wrong: 0.59,
  finish: 0.74,
  tick: 0.84,
  roll: 0.66,
  place: 0.82,
  applause: 0.55,
};
export type SoundName = keyof typeof levels;
export type PlaybackStatus = "played" | "muted" | "blocked";
export type MusicPhase = "off" | "lobby" | "question" | "final" | "board" | "victory";
type Clip = SoundName | "loop" | "board" | "victory" | "stadium-applause" | "bingo-loop";
let ctx: AudioContext | undefined;
let mix: DynamicsCompressorNode;
const cache = new Map<Clip, Promise<AudioBuffer>>();

export function unlockAudio() {
  try {
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioContext();
      cache.clear();
      mix = ctx.createDynamicsCompressor();
      mix.threshold.value = -6;
      mix.knee.value = 6;
      mix.ratio.value = 10;
      mix.attack.value = 0.003;
      mix.release.value = 0.16;
      mix.connect(ctx.destination);
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch {}
}

// Original, locally synthesized Bingo backing. No network audio or speech service.
function bingoLoop(context:AudioContext):AudioBuffer {
  const rate=context.sampleRate,beat=60/112,seconds=beat*8;
  const out=context.createBuffer(1,Math.round(rate*seconds),rate),data=out.getChannelData(0);
  const notes=[0,7,12,10, 3,7,15,12, 5,12,17,15, 7,10,14,7];
  for(let i=0;i<data.length;i++){
    const t=i/rate,step=Math.floor(t/(beat/2)),local=t-step*beat/2;
    const hz=220*Math.pow(2,notes[step%notes.length]/12);
    const envelope=Math.min(1,local/.012)*Math.exp(-local*10);
    const pluck=(Math.sin(2*Math.PI*hz*local)+.25*Math.sin(4*Math.PI*hz*local))*envelope;
    const pulse=t%beat,bassHz=110*Math.pow(2,[0,3,5,7][Math.floor(t/(beat*2))%4]/12);
    const bass=Math.sin(2*Math.PI*bassHz*pulse)*Math.min(1,pulse/.018)*Math.exp(-pulse*7);
    data[i]=.12*pluck+.07*bass;
  }
  return out;
}

function buffer(name: Clip) {
  if (!cache.has(name)) {
    const context = ctx!;
    if(name==="bingo-loop"){cache.set(name,Promise.resolve(bingoLoop(context)));return cache.get(name)!;}
    const file = name === "applause" ? "champion" : name;
    cache.set(
      name,
      fetch("/audio/" + file + ".mp3?v=2")
        .then((r) => {
          if (!r.ok) throw new Error("Audio unavailable");
          return r.arrayBuffer();
        })
        .then((a) => context.decodeAudioData(a))
        .catch((e) => {
          cache.delete(name);
          throw e;
        }),
    );
  }
  return cache.get(name)!;
}

export function useQuizSounds({initialEnabled=true,persist=true,toggleCue="correct"}:{initialEnabled?:boolean;persist?:boolean;toggleCue?:SoundName|false}={}) {
  const [enabled, set] = useState(initialEnabled);
  const [music, setMusic] = useState(false);
  const on = useRef(initialEnabled);
  const active = useRef(new Set<AudioBufferSourceNode>());
  const generation = useRef(0);
  const stopEffects = useCallback(() => {
    ++generation.current;
    active.current.forEach((source) => source.stop());
    active.current.clear();
  }, []);

  useEffect(() => {
    try {
      if(persist){on.current = localStorage.getItem("quiz-sound") !== "off";
      set(on.current);
      setMusic(localStorage.getItem("quiz-music") === "on");}
    } catch {}
    function hide() {
      if (document.hidden) stopEffects();
    }
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      document.removeEventListener("visibilitychange", hide);
      stopEffects();
    };
  }, [stopEffects,persist]);

  // Decode the large cues during the last review, before the spotlights start.
  const preparePodium = useCallback(() => {
    if (!ctx) return;
    const clips: Clip[] = on.current
      ? ["roll", "place", "applause", "stadium-applause"]
      : [];
    if (music) clips.push("victory");
    clips.forEach((name) => void buffer(name).catch(() => {}));
  }, [music]);

  const play = useCallback(
    async (
      name: SoundName,
      options?: { rate?: number; duration?: number },
    ): Promise<PlaybackStatus> => {
      if (!on.current) return "muted";
      if (document.hidden) return "blocked";
      if (name === "applause" || name === "roll") stopEffects();
      const run = generation.current;
      unlockAudio();
      const context = ctx;
      if (!context) return "blocked";
      try {
        // A blocked resume can hang indefinitely. Let the modal offer manual replay.
        if (name === "applause" && context.state !== "running")
          await Promise.race([
            context.resume(),
            new Promise<void>((r) => setTimeout(r, 850)),
          ]);
        const [sound, crowd] = await Promise.all([
          buffer(name),
          name === "applause"
            ? buffer("stadium-applause").catch(() => null)
            : null,
        ]);
        if (!on.current || run !== generation.current) return "muted";
        if (context.state !== "running" || document.hidden) return "blocked";
        const when = context.currentTime;
        const start = (clip: AudioBuffer, volume: number) => {
          const src = context.createBufferSource(),
            gain = context.createGain();
          gain.gain.value = volume;
          if (clip === crowd) {
            gain.gain.setValueAtTime(volume, when + 7);
            gain.gain.linearRampToValueAtTime(0, when + 10);
          }
          src.buffer = clip;
          src.playbackRate.value = options?.rate ?? 1;
          src.connect(gain).connect(mix);
          active.current.add(src);
          src.onended = () => {
            active.current.delete(src);
          };
          // Short fields start later in the roll so its crescendo still lands on #1.
          const offset = options?.duration
            ? Math.max(
                0,
                clip.duration - options.duration * src.playbackRate.value,
              )
            : 0;
          src.start(when, offset);
        };
        start(sound, levels[name]);
        if (crowd) start(crowd, 0.25);
        return "played";
      } catch {
        return "blocked";
      }
    },
    [stopEffects],
  );

  const toggle = useCallback(() => {
    on.current = !on.current;
    set(on.current);
    if(persist){try {
      localStorage.setItem("quiz-sound", on.current ? "on" : "off");
    } catch {}
    window.dispatchEvent(
      new CustomEvent("quiz-audio-settings", {
        detail: { effects: on.current },
      }),
    );}
    if (on.current) {unlockAudio();if(toggleCue)void play(toggleCue);}
    else stopEffects();
  }, [play, stopEffects,persist,toggleCue]);
  function toggleMusic() {
    unlockAudio();
    setMusic(!music);
    if(persist){try {
      localStorage.setItem("quiz-music", music ? "off" : "on");
    } catch {}}
  }
  // Find Match may enable the default music on a deliberate join/ready, only
  // if this device has never set a preference. Do not persist that auto-default
  // into other modes; only an explicit toggle writes quiz-music.
  function enableDefaultMusic() {
    if(!persist)return;
    try { if(localStorage.getItem("quiz-music")!==null)return; } catch { return; }
    unlockAudio(); setMusic(true);
  }
  return {
    enabled,
    toggle,
    music,
    toggleMusic,
    enableDefaultMusic,
    play,
    stopEffects,
    preparePodium,
  };
}
export type AudioControls = Pick<
  ReturnType<typeof useQuizSounds>,
  "enabled" | "toggle" | "music" | "toggleMusic"
>;

export function useMusic(music: boolean, phase: MusicPhase, urgency = 0, bingo=false) {
  const track = useRef<AudioBufferSourceNode | null>(null);
  const speed =
    phase === "final" ? 1.14 : phase === "question" ? 1 + 0.09 * Math.min(1, Math.max(0, urgency)) : 1;
  useEffect(() => {
    if (!music || phase === "off") return;
    const clip:Clip = bingo&&phase!=="victory"?"bingo-loop":phase==="final"?"board":phase === "board" || phase === "victory" ? phase : "loop";
    const level = { lobby: 0.28, question: 0.52, final:0.55, board: 0.63, victory: 0.8 }[
      phase
    ];
    let source: AudioBufferSourceNode | undefined;
    let gain: GainNode;
    let played = false;
    function stop() {
      if (source?.buffer) {
        const now = source.context.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.035);
        source.stop(now + 0.15);
      }
      track.current = null;
      source = undefined;
    }
    function start() {
      if (document.hidden) {
        stop();
        return;
      }
      if (source || (played && phase === "victory")) return;
      unlockAudio();
      if (!ctx || (phase === "victory" && ctx.state !== "running")) return;
      const context = ctx;
      gain = context.createGain();
      gain.gain.value = 0;
      const node = (source = context.createBufferSource());
      node.loop = phase !== "victory";
      track.current = node;
      node.connect(gain).connect(mix);
      buffer(clip)
        .then((sound) => {
          if (node !== source) return;
          node.buffer = sound;
          gain.gain.setTargetAtTime(
            level,
            context.currentTime,
            node.loop ? 0.07 : 0.01,
          );
          node.start();
          played = true;
        })
        .catch(() => {
          if (node === source) stop();
        });
    }
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      document.removeEventListener("visibilitychange", start);
      stop();
    };
  }, [music, phase, bingo]);
  useEffect(() => {
    if (ctx)
      track.current?.playbackRate.setTargetAtTime(speed, ctx.currentTime, 0.3);
  }, [speed, phase, music]);
}

// Short original, synthesized celebration. Uses the existing effects preference
// and browser audio unlock; no external recording or speech service is required.
export function playBingoSting() {
  if (typeof window === "undefined" || document.hidden) return;
  unlockAudio();
  if (ctx?.state === "running") {
    const audio=ctx, start=audio.currentTime+0.04;
    const notes=[587.33,739.99,659.25,880,783.99,987.77,1174.66];
    const times=[0,.14,.29,.45,.66,.82,.98];
    notes.forEach((hz,i)=>{
      const osc=audio.createOscillator(), gain=audio.createGain();
      const at=start+times[i], duration=i===6?.65:.18;
      osc.type=i%2?"triangle":"sine";osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(.10,at+.018);
      gain.gain.exponentialRampToValueAtTime(.001,at+duration);
      osc.connect(gain).connect(mix);osc.start(at);osc.stop(at+duration+.02);
      osc.onended=()=>{osc.disconnect();gain.disconnect()};
    });
  }
  try {
    if ("speechSynthesis" in window && "SpeechSynthesisUtterance" in window) {
      const call=new SpeechSynthesisUtterance("Bingo!");
      call.lang="en-US";call.rate=.92;call.pitch=1.08;call.volume=.8;
      window.speechSynthesis.speak(call);
    }
  } catch {}
}
