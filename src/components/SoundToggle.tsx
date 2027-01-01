"use client";
import { useMusic, type AudioControls, type MusicPhase } from "@/lib/sounds";

export function SoundToggle({
  audio,
  phase,
  urgency,
  bingo=false,
}: {
  audio: AudioControls;
  phase: MusicPhase;
  urgency?: number;
  bingo?:boolean;
}) {
  const { enabled, toggle, music, toggleMusic } = audio;
  useMusic(music, phase, urgency, bingo);
  const style =
    "rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-white/90 hover:bg-white/10";
  return (
    <div className="sound-controls flex flex-wrap gap-3">
      <button
        type="button"
        className={style}
        aria-pressed={music}
        onClick={toggleMusic}
      >
        ♫ Music {music ? "on" : "off"}
      </button>
      <button
        type="button"
        className={style}
        aria-pressed={enabled}
        onClick={toggle}
      >
        Effects {enabled ? "on" : "off"}
      </button>
    </div>
  );
}
