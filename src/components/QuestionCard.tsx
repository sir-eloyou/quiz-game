"use client";

import { useMemo } from "react";
import { answerStyle } from "@/lib/answer";
import { AnswerShape } from "@/components/AnswerShape";
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  TIME_LIMIT_OPTIONS,
  newOption,
  type QuestionDraft,
} from "@/lib/quiz";

function ClockIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2M9.5 2.5h5" strokeLinecap="round" />
    </svg>
  );
}

function TrashIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function QuestionCard({
  q,
  index,
  total,
  error,
  onChange,
  onMove,
  onRemove,
}: {
  q: QuestionDraft;
  index: number;
  total: number;
  error: string | undefined;
  onChange: (next: QuestionDraft) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const timeOptions = useMemo(() => {
    const set = new Set<number>([...TIME_LIMIT_OPTIONS, q.timeLimit]);
    return [...set].sort((a, b) => a - b);
  }, [q.timeLimit]);

  function updateOption(optionIndex: number, text: string) {
    onChange({ ...q, options: q.options.map((o, i) => (i === optionIndex ? { ...o, text } : o)) });
  }

  function removeOption(optionIndex: number) {
    if (q.options.length <= MIN_OPTIONS) return;
    const options = q.options.filter((_, i) => i !== optionIndex);
    let correctIndex = q.correctIndex;
    if (optionIndex === correctIndex) correctIndex = 0;
    else if (optionIndex < correctIndex) correctIndex -= 1;
    correctIndex = Math.min(Math.max(correctIndex, 0), options.length - 1);
    onChange({ ...q, options, correctIndex });
  }

  return (
    <section
      id={`question-${q.key}`}
      aria-label={`Question ${index + 1}`}
      className={`scroll-mt-6 rounded-3xl border bg-stage-800/70 p-4 shadow-lg shadow-black/20 transition sm:p-6 ${
        error ? "border-answer-red/70 ring-2 ring-answer-red/40" : "border-white/10"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-sun-400 px-3 py-1 font-display text-sm font-bold text-stage-900">
          Question {index + 1}
        </span>
        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-1.5 rounded-xl bg-stage-900/60 px-2.5 py-2 text-sm font-bold text-white ring-1 ring-white/10">
            <ClockIcon />
            <span className="sr-only">Time limit in seconds</span>
            <select
              aria-label={`Time limit for question ${index + 1}`}
              value={q.timeLimit}
              onChange={(e) => onChange({ ...q, timeLimit: Number(e.target.value) })}
              className="cursor-pointer bg-transparent font-bold text-white outline-none [&>option]:text-stage-900"
            >
              {timeOptions.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds}s
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`Move question ${index + 1} up`}
            title="Move up"
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-white ring-1 ring-white/10 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label={`Move question ${index + 1} down`}
            title="Move down"
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-white ring-1 ring-white/10 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={total <= 1}
            aria-label={`Delete question ${index + 1}`}
            title={total <= 1 ? "A quiz needs at least one question" : "Delete question"}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-[#ffb3bf] ring-1 ring-white/10 transition hover:bg-answer-red/20 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      <label className="mt-4 block">
        <span className="sr-only">Question {index + 1} text</span>
        <textarea
          value={q.text}
          onChange={(e) => onChange({ ...q, text: e.target.value })}
          rows={2}
          maxLength={300}
          placeholder="Type your question…"
          className="w-full resize-none rounded-2xl border-2 border-white/10 bg-stage-900/60 px-4 py-3 font-display text-lg leading-snug font-medium text-white placeholder-white/35 outline-none transition focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
        />
      </label>

      <div className="mt-4 space-y-2.5">
        {q.options.map((opt, oi) => {
          const style = answerStyle(oi);
          const isCorrect = q.correctIndex === oi;
          return (
            <div
              key={opt.key}
              className={`flex items-center gap-2 rounded-2xl bg-gradient-to-br p-2 shadow-md shadow-black/20 transition sm:gap-3 sm:p-2.5 ${style.tile} ${style.text} ${
                isCorrect ? "ring-4 ring-white" : ""
              }`}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/15" aria-hidden="true">
                <AnswerShape shape={style.shape} className="h-5 w-5 drop-shadow" />
              </span>
              <input
                value={opt.text}
                onChange={(e) => updateOption(oi, e.target.value)}
                maxLength={150}
                placeholder={`Answer ${oi + 1}`}
                aria-label={`Answer ${oi + 1} for question ${index + 1}`}
                className={`min-w-0 flex-1 bg-transparent font-display text-base font-semibold outline-none placeholder:opacity-60 sm:text-lg ${style.text}`}
              />
              <button
                type="button"
                onClick={() => onChange({ ...q, correctIndex: oi })}
                aria-pressed={isCorrect}
                aria-label={`Mark answer ${oi + 1} as correct for question ${index + 1}`}
                title="Mark this answer as correct"
                className={`shrink-0 rounded-xl px-2.5 py-2 text-xs font-extrabold transition sm:px-3 sm:text-sm ${
                  isCorrect ? "bg-white text-stage-900 shadow-md" : "bg-black/20 text-white hover:bg-black/35"
                }`}
              >
                {isCorrect ? "✓ Correct" : "Correct?"}
              </button>
              {q.options.length > MIN_OPTIONS ? (
                <button
                  type="button"
                  onClick={() => removeOption(oi)}
                  aria-label={`Remove answer ${oi + 1} from question ${index + 1}`}
                  title="Remove answer"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-black/20 text-sm font-bold text-white transition hover:bg-black/35"
                >
                  ✕
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-answer-red/25 px-3 py-2 text-sm font-bold text-white">
          {error}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {q.options.length < MAX_OPTIONS ? (
          <button
            type="button"
            onClick={() => onChange({ ...q, options: [...q.options, newOption()] })}
            className="rounded-xl border-2 border-dashed border-white/20 px-3.5 py-2 text-sm font-bold text-white/80 transition hover:border-sun-400/60 hover:text-white"
          >
            + Add answer ({q.options.length}/{MAX_OPTIONS})
          </button>
        ) : (
          <span className="text-xs font-semibold text-white/45">4 answers is the maximum</span>
        )}
        <span className="text-xs font-semibold text-white/45">Pick the correct answer with the “Correct?” button</span>
      </div>
    </section>
  );
}
