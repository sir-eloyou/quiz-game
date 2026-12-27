"use client";
import type { HeroVoice } from "./useHeroVoice";
export function HeroVoiceCaption({ voice, controls = true, compact = false }: { voice: HeroVoice; controls?: boolean; compact?: boolean }) {
  const { line, revealed, status } = voice;
  const quote =
    line.kind !== "Inspired reflection" &&
    line.kind !== "Original hero encouragement";
  return (
    <div className={compact ? "hero-voice-control hero-voice-compact" : "hero-voice-control"} role="region" aria-label="Hero voice">
      {controls && <button
        type="button"
        className="hero-voice-icon"
        aria-label={revealed ? "Replay hero message" : "Hear hero message"}
        title="Hear hero message"
        onClick={voice.play}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 9v6h4l5 4V5L7 9H3ZM16 9c2 1 2 5 0 6m3-9c4 3 4 9 0 12" />
        </svg>
      </button>}
      {controls && status === "speaking" && (
        <button
          type="button"
          className="hero-voice-icon"
          aria-label="Stop hero message"
          title="Stop hero message"
          onClick={voice.stop}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <rect
              x="3"
              y="3"
              width="12"
              height="12"
              rx="2"
              fill="currentColor"
            />
          </svg>
        </button>
      )}
      <div aria-live="polite" className="hero-voice-inline">
        {compact ? revealed && (status === "speaking" ? (
          <span className="hero-voice-line">{voice.greeting ?? (quote ? <q>{line.text}</q> : line.text)}</span>
        ) : status === "muted" || !voice.effects ? <small>Effects muted</small> : status === "unavailable" ? <small>Voice unavailable · Read message in Details</small> : null) : revealed && (
          <>
            {voice.greeting && <b className="block">{voice.greeting}</b>}
            <span className="hero-voice-line">
              {quote ? <q>{line.text}</q> : line.text}
            </span>
            <small>
              {line.kind}
              {line.reference && (
                <>
                  {" "}
                  ·{" "}
                  <a href={line.source} target="_blank" rel="noreferrer">
                    {line.reference}
                  </a>
                </>
              )}
              {!voice.effects
                ? " · Effects muted"
                : status === "unavailable"
                  ? " · Voice unavailable — caption shown"
                  : status === "speaking"
                    ? " · Speaking…"
                    : ""}
            </small>
          </>
        )}
      </div>
    </div>
  );
}
