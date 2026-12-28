"use client";
import { useRef, useState } from "react";
import { findWord, line, wordIssue, type Board } from "@/lib/wordSearch";
import type { Question } from "./model";
import "./word-search.css";

export function WordSettings({
  q,
  update,
}: {
  q: Question;
  update: (patch: Partial<Question>) => void;
}) {
  const error = wordIssue(q.key, q.distractors ?? [], q.difficulty);
  return (
    <section className="stack word-settings">
      <label>
        Answers · separate with commas
        <input
          placeholder="MARS"
          value={q.key.join(",")}
          onChange={(e) => update({ key: e.target.value.split(",") })}
        />
      </label>
      <label>
        Distractor words (optional)
        <input
          placeholder="EARTH,VENUS"
          value={(q.distractors ?? []).join(",")}
          onChange={(e) => update({ distractors: e.target.value.split(",") })}
        />
      </label>
      <label>
        Optional hint
        <input
          value={q.wordHint ?? ""}
          onChange={(e) => update({ wordHint: e.target.value })}
        />
      </label>
      <small>
        {error ||
          (q.kind === "Speed Hunt"
            ? "Add 2–6 targets. Each correct word earns points. Find all for full credit."
            : "One answer starts Find the Answer. Multiple answers start Word Hunt. Preview generates a fresh grid.")}
      </small>
    </section>
  );
}

export function WordGrid({
  board,
  speed = false,
  selected = [],
  change,
  hint,
  locked = false,
}: {
  board: Board;
  speed?: boolean;
  selected?: string[];
  change?: (v: string[]) => void;
  hint?: string;
  locked?: boolean;
}) {
  const [start, anchor] = useState<number | null>(null),
    [end, hover] = useState<number | null>(null),
    [error, warn] = useState("");
  const drag = useRef<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const n = board.size,
    interactive = !!change && !locked;
  const pending = start === null ? [] : line(n, start, end ?? start);
  const traces = useRef(new Map<string, number[]>());
  const marked = new Set(
    selected.flatMap((w) => traces.current.get(w) ?? findWord(board, w)),
  );
  function clear() {
    anchor(null);
    hover(null);
    drag.current = null;
  }
  function finish(a: number, b: number) {
    clear();
    if (!interactive) return;
    const path = line(n, a, b);
    if (path.length < 2) {
      warn("Choose a straight line of at least two letters.");
      return;
    }
    const w = path.map((i) => board.letters[i]).join("");
    if (selected.includes(w)) {
      warn("Already selected.");
      return;
    }
    if (selected.length === board.count && board.count > 1) {
      warn("Remove a word to change your selection.");
      return;
    }
    warn("");
    traces.current.set(w, path);
    change?.(board.count === 1 ? [w] : [...selected, w]);
  }
  function tap(i: number) {
    if (start === null) {
      anchor(i);
      hover(i);
      warn("");
    } else if (start === i) clear();
    else finish(start, i);
  }
  function cell(x: number, y: number) {
    const rect = grid.current!.getBoundingClientRect();
    if (x < rect.left || y < rect.top || x >= rect.right || y >= rect.bottom)
      return null;
    return (
      Math.floor(((x - rect.left) * n) / rect.width) +
      n * Math.floor(((y - rect.top) * n) / rect.height)
    );
  }
  return (
    <div className="word-game">
      <div className="word-head">
        <b>
          {speed
            ? "Speed Hunt"
            : board.count === 1
              ? "Find the Answer"
              : "Word Hunt"}
        </b>
        <span>
          {selected.length} / {board.count}
        </span>
      </div>
      {change && (
        <small>
          Drag from first to last letter or tap both ends. Tap a selected word
          to remove it.
        </small>
      )}
      {hint && (
        <details>
          <summary>Show hint</summary>
          {hint}
        </details>
      )}
      <div
        ref={grid}
        className="word-grid"
        style={{ gridTemplateColumns: "repeat(" + n + ",minmax(0,1fr))" }}
        data-play={interactive}
        role="group"
        aria-label="Letter grid"
        onPointerDown={(e) => {
          if (!interactive || !e.isPrimary || e.button !== 0) return;
          const i = cell(e.clientX, e.clientY);
          if (i === null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = i;
          if (start === null) {
            anchor(i);
            hover(i);
            warn("");
          } else if (start !== i) {
            finish(start, i);
            drag.current = null;
          }
        }}
        onPointerMove={(e) => {
          if (drag.current !== null && e.isPrimary) {
            const i = cell(e.clientX, e.clientY);
            if (i !== null) hover(i);
          }
        }}
        onPointerCancel={clear}
        onPointerUp={(e) => {
          if (!e.isPrimary || drag.current === null) return;
          const i = cell(e.clientX, e.clientY),
            a = drag.current;
          drag.current = null;
          if (i === null) clear();
          else if (i !== a) finish(a, i);
          else hover(i);
        }}
      >
        {[...board.letters].map((c, i) => (
          <button
            type="button"
            key={i}
            disabled={!interactive}
            aria-label={
              c + " row " + (1 + Math.floor(i / n)) + " column " + ((i % n) + 1)
            }
            data-mark={
              pending.includes(i) ? "active" : marked.has(i) ? "chosen" : ""
            }
            onClick={(e) => {
              if (!e.detail && interactive) tap(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") clear();
              const offset = (
                {
                  ArrowRight: 1,
                  ArrowLeft: -1,
                  ArrowDown: n,
                  ArrowUp: -n,
                } as Record<string, number>
              )[e.key];
              if (offset) {
                e.preventDefault();
                (grid.current?.children[i + offset] as HTMLElement)?.focus();
              }
            }}
          >
            {c}
          </button>
        ))}
      </div>
      {change && (
        <div className="word-actions" aria-live="polite">
          {selected.map((w) => (
            <button
              type="button"
              key={w}
              disabled={locked}
              onClick={() => {
                clear();
                warn("");
                change(selected.filter((x) => x !== w));
              }}
            >
              {w} ×
            </button>
          ))}
          {start !== null && (
            <button type="button" onClick={clear}>
              {pending.map((i) => board.letters[i]).join("") || "Cancel"} ×
            </button>
          )}
          {error && <small>{error}</small>}
        </div>
      )}
    </div>
  );
}
