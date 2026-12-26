"use client";
import { useMusic } from "@/lib/sounds";
export function SoundToggle({
  enabled,
  onToggle,
  quiet = false,
  urgency = 0,
  finished = false,
}: {
  enabled: boolean;
  onToggle: () => void;
  quiet?: boolean;
  urgency?: number;
  finished?: boolean;
}) {
  const { music, toggleMusic } = useMusic(quiet, finished, urgency);
  const style =
    "rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-white/90 hover:bg-white/10";
  return (
    <div className="sound-controls flex flex-wrap gap-3">
      {!finished && (
        <button
          type="button"
          className={style}
          aria-pressed={music}
          onClick={toggleMusic}
        >
          ♫ Music {music ? "on" : "off"}
        </button>
      )}
      <button
        type="button"
        className={style}
        aria-pressed={enabled}
        onClick={onToggle}
      >
        Effects {enabled ? "on" : "off"}
      </button>
    </div>
  );
}
