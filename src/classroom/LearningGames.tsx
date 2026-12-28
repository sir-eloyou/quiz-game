"use client";
import { useEffect, useState } from "react";
import type { Question } from "./model";
import { gameIssue } from "@/lib/learningGames";
import type { SoundName } from "@/lib/sounds";
import "./learning-games.css";

type Props = {
  q: Question;
  value: string[];
  set: (v: string[]) => void;
  play?: (sound: SoundName) => void;
};
export function GameSettings({
  q,
  update,
}: {
  q: Question;
  update: (p: Partial<Question>) => void;
}) {
  const memory = q.kind === "Memory Match";
  return (
    <div className="stack">
      <label>
        {memory ? "Card labels · separate with commas" : "Secret answer"}
        <input
          placeholder={memory ? "Sun, Moon, Star" : "PLANET"}
          value={q.key.join(",")}
          onChange={(e) => update({ key: e.target.value.split(",") })}
        />
      </label>
      {!memory && (
        <label>
          Optional hint
          <input
            value={q.wordHint ?? ""}
            onChange={(e) => update({ wordHint: e.target.value })}
          />
        </label>
      )}
      <small>
        {gameIssue(q.kind, q.key) ||
          "Use Student preview to play a sample round."}
      </small>
    </div>
  );
}
export function LearningGame({ q, value, set, play }: Props) {
  const [open, flip] = useState<number[]>([]);
  const deck = q.bank ?? [];
  const memory = q.kind === "Memory Match";
  const word = value[0] || "";
  const length = q.wordLength ?? deck.length;
  const used = new Set<number>();
  for (const c of word)
    used.add(deck.findIndex((x, i) => x === c && !used.has(i)));
  useEffect(() => {
    if (open.length !== 2) return;
    const id = setTimeout(() => flip([]), 750);
    return () => clearTimeout(id);
  }, [open]);
  function turn(i: number) {
    if (open.includes(i) || open.length === 2 || value.includes(deck[i]))
      return;
    if (open.length === 1 && deck[open[0]] === deck[i]) {
      set([...value, deck[i]]);
      flip([]);
      play?.("place");
    } else {
      flip([...open, i]);
      play?.("tick");
    }
  }
  return (
    <div className="learning-game">
      <div className="game-label">
        <strong>{q.kind}</strong>
        <span aria-live="polite">
          {memory
            ? value.length + " / " + deck.length / 2 + " pairs"
            : word.length + " / " + length + " letters"}
        </span>
      </div>
      {q.wordHint && (
        <details>
          <summary>Show hint</summary>
          {q.wordHint}
        </details>
      )}
      {memory ? (
        <div className="memory-deck">
          {deck.map((label, i) => {
            const paired = value.includes(label),
              visible = paired || open.includes(i);
            return (
              <button
                type="button"
                key={i}
                aria-label={"Card " + (i + 1) + (visible ? " " + label : "")}
                data-face={paired ? "paired" : visible ? "up" : "down"}
                disabled={paired || open.length === 2}
                onClick={() => turn(i)}
              >
                {visible ? label : "✦"}
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="letter-slots" aria-label="Answer" aria-live="polite">
            {Array.from({ length }, (_, i) => (
              <span key={i} data-filled={!!word[i]}>
                {word[i] || "·"}
              </span>
            ))}
          </div>
          {q.kind === "Mystery Word" ? (
            <label>
              Guess the word
              <input
                autoComplete="off"
                value={word}
                maxLength={length}
                placeholder="Type your guess"
                onChange={(e) =>
                  set([
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-ZÑ]/g, "")
                      .slice(0, length),
                  ])
                }
              />
            </label>
          ) : (
            <>
              <div className="letter-deck">
                {deck.map((letter, i) => (
                  <button
                    type="button"
                    key={i}
                    disabled={used.has(i)}
                    onClick={() => {
                      set([word + letter]);
                      play?.("tick");
                    }}
                  >
                    {letter}
                  </button>
                ))}
              </div>
              <div className="line">
                <button
                  type="button"
                  disabled={!word}
                  onClick={() => set([word.slice(0, -1)])}
                >
                  Undo
                </button>
                <button type="button" disabled={!word} onClick={() => set([])}>
                  Clear
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
