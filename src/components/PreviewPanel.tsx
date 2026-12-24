"use client";

import { ANSWER_STYLES, answerStyle } from "@/lib/answer";
import { AnswerShape } from "@/components/AnswerShape";

export type PreviewQuestion = {
  text: string;
  timeLimit: number;
  options: { text: string; isCorrect: boolean }[];
};

export function PreviewPanel({
  title,
  questions,
  index,
  onChangeIndex,
  onBack,
}: {
  title: string;
  questions: PreviewQuestion[];
  index: number;
  onChangeIndex: (next: number) => void;
  onBack: () => void;
}) {
  const total = questions.length;
  const safeIndex = total === 0 ? 0 : Math.min(Math.max(index, 0), total - 1);
  const q = total > 0 ? questions[safeIndex] : null;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-sm font-semibold tracking-[0.2em] text-sun-400 uppercase">Big-screen preview</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">{title.trim() || "Untitled quiz"}</h1>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-2xl border-2 border-white/15 bg-white/5 px-4 py-2.5 font-display text-base font-bold text-white transition hover:bg-white/10"
        >
          ← Back to editing
        </button>
      </div>

      {!q ? (
        <div className="mt-6 rounded-[2rem] border-2 border-dashed border-white/15 bg-stage-800/50 px-6 py-20 text-center">
          <p className="font-display text-2xl font-semibold text-white">Nothing to preview yet</p>
          <p className="mt-1 text-white/65">Add a question, then come back here.</p>
        </div>
      ) : (
        <>
          <div className="animate-pop mt-6 overflow-hidden rounded-[2rem] border border-white/10 bg-stage-800/85 shadow-2xl shadow-black/50">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/5 px-5 py-4 sm:px-8">
              <span className="rounded-full bg-white/10 px-3 py-1 font-display text-sm font-semibold text-white">
                Question {safeIndex + 1} of {total}
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-sun-400 px-3.5 py-1 font-display text-sm font-bold text-stage-900">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <circle cx="12" cy="13" r="8" />
                  <path d="M12 9v4l2.5 2M9.5 2.5h5" strokeLinecap="round" />
                </svg>
                {q.timeLimit}s
              </span>
            </div>

            <div className="px-5 py-8 sm:px-8 sm:py-10">
              <p className="text-center font-display text-2xl leading-snug font-semibold text-white sm:text-4xl">
                {q.text.trim() || "Your question appears here"}
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-4">
                {q.options.map((opt, i) => {
                  const style = answerStyle(i);
                  return (
                    <div
                      key={i}
                      className={`relative flex min-h-[4.5rem] items-center gap-3 rounded-2xl px-4 py-4 shadow-lg shadow-black/25 sm:min-h-[5.5rem] sm:px-5 ${style.solid} ${style.text} ${
                        opt.isCorrect ? "ring-4 ring-white/90 ring-offset-2 ring-offset-stage-800" : ""
                      }`}
                    >
                      <AnswerShape shape={style.shape} className="h-7 w-7 shrink-0 drop-shadow" />
                      <span className="min-w-0 flex-1 font-display text-lg leading-tight font-semibold break-words sm:text-xl">
                        {opt.text || <span className="opacity-60">Answer {i + 1}</span>}
                      </span>
                      {opt.isCorrect ? (
                        <span className="absolute -top-2.5 -right-2 rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-stage-900 shadow">
                          ✓ Correct
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-white/5 px-5 py-4 sm:px-8">
              <button
                type="button"
                onClick={() => onChangeIndex(safeIndex - 1)}
                disabled={safeIndex === 0}
                className="rounded-xl border-2 border-white/15 px-4 py-2 font-display text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
              >
                ← Previous
              </button>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {questions.map((_, i) => (
                  <span
                    key={i}
                    className={`h-2 rounded-full transition-all ${i === safeIndex ? "w-5 bg-sun-400" : "w-2 bg-white/25"}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => onChangeIndex(safeIndex + 1)}
                disabled={safeIndex >= total - 1}
                className="rounded-xl border-2 border-white/15 px-4 py-2 font-display text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
              >
                Next →
              </button>
            </div>
          </div>

          <p className="mt-4 text-center text-sm text-white/55">
            In a live game, players tap one of the four colored answers on their phone. The white ring shows the correct
            answer.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {ANSWER_STYLES.map((s) => (
              <span key={s.name} className={`rounded-full px-3 py-1 text-xs font-bold ${s.solid} ${s.text}`}>
                {s.name}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
