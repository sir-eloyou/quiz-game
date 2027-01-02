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

// Original eight-bar Bingo theme: warm mallet melody, soft chord plucks,
// rounded bass and light shaker/wood percussion. Synthesized locally so it
// works offline and never fetches a recording. Tails wrap across the loop.
function bingoLoop(context:AudioContext):AudioBuffer {
  const rate=context.sampleRate, beat=60/108, seconds=beat*32;
  const frames=Math.round(rate*seconds);
  const out=context.createBuffer(2,frames,rate);
  const left=out.getChannelData(0), right=out.getChannelData(1);
  const tau=2*Math.PI;
  const hz=(midi:number)=>440*Math.pow(2,(midi-69)/12);
  function add(start:number,duration:number,pan:number,voice:(t:number,n:number)=>number){
    const first=Math.round(start*rate), length=Math.ceil(duration*rate);
    const l=Math.sqrt((1-pan)/2), r=Math.sqrt((1+pan)/2);
    for(let n=0;n<length;n++){
      const i=(first+n)%frames, v=voice(n/rate,n);
      left[i]+=v*l;right[i]+=v*r;
    }
  }
  function mallet(at:number,note:number,volume:number,pan:number){
    const f=hz(note);
    add(at,.85,pan,t=>{
      const env=Math.min(1,t/.008)*Math.exp(-t*6.5)*Math.min(1,(.85-t)/.06);
      return volume*env*(Math.sin(tau*f*t)+.31*Math.sin(tau*f*3.01*t)*Math.exp(-t*8)
        +.10*Math.sin(tau*f*5.04*t)*Math.exp(-t*12));
    });
  }
  function bass(at:number,note:number){
    const f=hz(note);
    add(at,.66,0,t=>.105*Math.min(1,t/.018)*Math.exp(-t*4.8)*Math.min(1,(.66-t)/.06)*
      (Math.sin(tau*f*t)+.18*Math.sin(tau*f*2*t)));
  }
  // D major, with a gentle minor turn before the final resolution.
  const chords=[
    [50,57,62,66],[47,54,59,62],[43,50,55,59],[45,52,57,61],
    [50,57,62,66],[42,49,54,57],[43,50,55,59],[45,52,57,61],
  ];
  // [beat within bar, MIDI note, strength]; rests leave room for questions.
  const melody=[
    [[0,74,.9],[.75,78,.65],[1.5,81,.85],[2.5,76,.7],[3.25,74,.65]],
    [[0,71,.85],[1,74,.65],[1.75,78,.8],[3,76,.65]],
    [[0,74,.85],[.75,71,.6],[1.5,67,.8],[2.5,71,.65],[3.25,74,.75]],
    [[0,76,.8],[1,73,.7],[2,69,.8],[3,73,.6]],
    [[0,78,.85],[.75,81,.7],[1.5,83,.8],[2.5,81,.65],[3.25,78,.7]],
    [[0,73,.8],[1,69,.7],[1.75,66,.8],[3,69,.65]],
    [[0,71,.8],[.75,74,.65],[1.5,79,.85],[2.5,78,.65],[3.25,74,.7]],
    [[0,76,.8],[1,73,.7],[2,69,.65],[3,73,.55]],
  ];
  let seed=9271;
  for(let bar=0;bar<8;bar++){
    const start=bar*4*beat, chord=chords[bar];
    bass(start,chord[0]);bass(start+2*beat,chord[0]+7);
    [1,2,3].forEach((n,j)=>mallet(start+(1.5+j*.03)*beat,chord[n],.023,-.65+j*.24));
    [1,2,3].forEach((n,j)=>mallet(start+(3.5+j*.03)*beat,chord[n],.019,.55-j*.2));
    for(const [offset,note,strength] of melody[bar]){
      mallet(start+offset*beat,note,.082*strength,.22);
    }
    for(let step=0;step<8;step++){
      const at=start+step*beat/2;
      let prev=0;
      add(at,.055,step%2?-.5:.5,t=>{
        seed=(seed*1664525+1013904223)>>>0;
        const noise=seed/2147483648-1, high=noise-prev;prev=noise;
        return .012*(step%2?.85:.5)*high*Math.min(1,t/.003)*Math.exp(-t*85);
      });
      if(step===2||step===6){
        const f=step===2?720:880;
        add(at,.10,.08,t=>.024*Math.min(1,t/.004)*Math.exp(-t*45)*Math.sin(tau*f*t));
      }
    }
  }
  let peak=0;
  for(let i=0;i<frames;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  if(peak>0){const scale=.58/peak;for(let i=0;i<frames;i++){left[i]*=scale;right[i]*=scale;}}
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
  // Keep Bingo's theme running across question/reveal transitions rather than
  // restarting the melody each round. Other modes retain their existing cues.
  const musicPhase=bingo&&phase!=="off"&&phase!=="victory"?"question":phase;
  const speed = bingo?1:
    phase === "final" ? 1.14 : phase === "question" ? 1 + 0.09 * Math.min(1, Math.max(0, urgency)) : 1;
  useEffect(() => {
    if (!music || musicPhase === "off") return;
    const clip:Clip = bingo&&musicPhase!=="victory"?"bingo-loop":musicPhase==="final"?"board":musicPhase === "board" || musicPhase === "victory" ? musicPhase : "loop";
    const level = bingo&&musicPhase!=="victory"?.42:{ lobby: 0.28, question: 0.52, final:0.55, board: 0.63, victory: 0.8 }[
      musicPhase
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
      if (source || (played && musicPhase === "victory")) return;
      unlockAudio();
      if (!ctx || (musicPhase === "victory" && ctx.state !== "running")) return;
      const context = ctx;
      gain = context.createGain();
      gain.gain.value = 0;
      const node = (source = context.createBufferSource());
      node.loop = musicPhase !== "victory";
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
  }, [music, musicPhase, bingo]);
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
