"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DeleteQuizButton } from "./DeleteQuizButton";
import { saveQuizAction } from "@/app/quizzes/actions";
import { HostQuizButton } from "@/components/HostQuizButton";
import { LocalQuizPlayer } from "@/components/LocalQuizPlayer";
import { PreviewPanel, type PreviewQuestion } from "@/components/PreviewPanel";
import { QuestionCard } from "@/components/QuestionCard";
import {
  MAX_TIME_LIMIT,
  MIN_TIME_LIMIT,
  hasErrors,
  newQuestion,
  normalizeQuestions,
  validateDraft,
  type DraftErrors,
  type QuestionDraft,
  type QuizDraft,
} from "@/lib/quiz";

const EMPTY_ERRORS: DraftErrors = { title: null, questions: {}, form: null };

export function QuizEditor({ initial, startLocal = false }: { initial: QuizDraft; startLocal?: boolean }) {
  const router = useRouter();
  const [quizId, setQuizId] = useState<string | null>(initial.id);
  const [title, setTitle] = useState(initial.title);
  const [questions, setQuestions] = useState<QuestionDraft[]>(initial.questions);
  const [mode, setMode] = useState<"edit" | "preview" | "local">(startLocal ? "local" : "edit");
  const [previewIndex, setPreviewIndex] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const footerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const footer = footerRef.current;
    if (!footer || mode === "local") return;
    const update = () => document.documentElement.style.setProperty("--cq-editor-footer-height", footer.getBoundingClientRect().height + "px");
    update();
    const observer = new ResizeObserver(update);
    observer.observe(footer);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--cq-editor-footer-height");
    };
  }, [mode]);

  const [errors, setErrors] = useState<DraftErrors>(EMPTY_ERRORS);
  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const previewQuestions: PreviewQuestion[] = useMemo(
    () =>
      normalizeQuestions(questions).map((q) => ({
        text: q.text,
        timeLimit: q.timeLimit,
        options: q.options,
      })),
    [questions],
  );

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function markDirty() {
    setDirty(true);
    setStatus((prev) => (prev?.type === "ok" ? null : prev));
  }

  function changeTitle(value: string) {
    setTitle(value);
    if (errors.title) setErrors((prev) => ({ ...prev, title: null }));
    markDirty();
  }

  function changeQuestion(key: string, next: QuestionDraft) {
    setQuestions((prev) => prev.map((q) => (q.key === key ? next : q)));
    if (errors.questions[key]) {
      setErrors((prev) => {
        const rest = { ...prev.questions };
        delete rest[key];
        return { ...prev, questions: rest };
      });
    }
    markDirty();
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    markDirty();
  }

  function removeQuestion(key: string) {
    setQuestions((prev) => (prev.length <= 1 ? prev : prev.filter((q) => q.key !== key)));
    markDirty();
  }

  function addQuestion() {
    setQuestions((prev) => [...prev, newQuestion()]);
    setErrors((prev) => ({ ...prev, form: null }));
    markDirty();
    window.setTimeout(() => {
      const sections = document.querySelectorAll<HTMLElement>('section[id^="question-"]');
      sections[sections.length - 1]?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  async function handleSave() {
    const draft: QuizDraft = { id: quizId, title, questions };
    const nextErrors = validateDraft(draft);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      const firstError =
        nextErrors.form ?? nextErrors.title ?? Object.values(nextErrors.questions)[0] ?? "Check the quiz and try again.";
      setStatus({ type: "error", text: firstError });
      setMode("edit");
      const firstKey = Object.keys(nextErrors.questions)[0];
      if (firstKey) {
        window.requestAnimationFrame(() => {
          document.getElementById(`question-${firstKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      }
      return;
    }

    setSaving(true);
    setStatus(null);
    try {
      const res = await saveQuizAction({
        quizId,
        title,
        questions: normalizeQuestions(questions),
      });
      if (!res.ok) {
        setStatus({ type: "error", text: res.error });
        return;
      }
      setDirty(false);
      setStatus({ type: "ok", text: quizId ? "Changes saved." : "Quiz saved." });
      if (quizId === null) {
        setQuizId(res.quizId);
        router.replace(`/quizzes/${res.quizId}`);
      } else {
        router.refresh();
      }
    } catch {
      setStatus({ type: "error", text: "Could not save. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  const questionCount = questions.length;

  return (
    <>
      <main className="cq-quiz-editor mx-auto w-full max-w-4xl px-4 sm:px-6">
        {mode === "local" ? (
          <LocalQuizPlayer title={title} questions={previewQuestions} onBack={() => setMode("edit")} />
        ) : mode === "preview" ? (
          <PreviewPanel
            title={title}
            questions={previewQuestions}
            index={previewIndex}
            onChangeIndex={setPreviewIndex}
            onBack={() => setMode("edit")}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <Link href="/classroom" className="text-sm font-bold text-white/60 transition hover:text-white">
                  ← My quizzes
                </Link>
                <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
                  {quizId ? "Edit quiz" : "New quiz"}
                </h1>
              </div>
              {quizId ? <HostQuizButton quizId={quizId} /> : null}
              <div
                role="group"
                aria-label="Editor mode"
                className="cq-editor-modes inline-flex rounded-2xl border border-white/10 bg-stage-800/70 p-1 font-display text-sm font-bold"
              >
                <button
                  type="button"
                  onClick={() => setMode("edit")}
                  aria-pressed={true}
                  className="rounded-xl bg-sun-400 px-4 py-2 text-stage-900"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewIndex(0);
                    setMode("preview");
                  }}
                  aria-pressed={false}
                  className="rounded-xl px-4 py-2 text-white/75 transition hover:text-white"
                >
                  Preview
                </button>
                <button type="button" onClick={() => {
                    const nextErrors = validateDraft({ id: quizId, title, questions });
                    if (hasErrors(nextErrors)) {
                      setErrors(nextErrors); setStatus({type:"error", text:"Complete your quiz questions before playing."}); return;
                    }
                    setMode("local");
                  }} aria-pressed={false} className="rounded-xl px-4 py-2 text-white/75 transition hover:text-white">Play on this device</button>
              </div>
            </div>

            <div className="mt-6 space-y-5">
              <section className="rounded-3xl border border-white/10 bg-stage-800/70 p-5 shadow-lg shadow-black/20 sm:p-6">
                <label htmlFor="quiz-title" className="mb-1.5 block text-sm font-bold text-white/80">
                  Quiz title
                </label>
                <input
                  id="quiz-title"
                  value={title}
                  onChange={(e) => changeTitle(e.target.value)}
                  maxLength={100}
                  placeholder="e.g. Science Trivia Night"
                  aria-invalid={errors.title ? true : undefined}
                  className={`w-full rounded-2xl border-2 bg-stage-900/60 px-4 py-3.5 font-display text-xl font-semibold text-white placeholder-white/35 outline-none transition focus:ring-4 focus:ring-sun-400/20 sm:text-2xl ${
                    errors.title ? "border-answer-red/70" : "border-white/10 focus:border-sun-400"
                  }`}
                />
                {errors.title ? (
                  <p role="alert" className="mt-2 text-sm font-bold text-[#ffb3bf]">
                    {errors.title}
                  </p>
                ) : (
                  <p className="mt-2 text-xs font-semibold text-white/45">
                    {questionCount} {questionCount === 1 ? "question" : "questions"} · changes are saved when you press
                    Save
                  </p>
                )}
              </section>

              {questions.map((q, qi) => (
                <QuestionCard
                  key={q.key}
                  q={q}
                  index={qi}
                  total={questionCount}
                  error={errors.questions[q.key]}
                  onChange={(next) => changeQuestion(q.key, next)}
                  onMove={(dir) => moveQuestion(qi, dir)}
                  onRemove={() => removeQuestion(q.key)}
                />
              ))}

              {errors.form ? (
                <p role="alert" className="rounded-2xl bg-answer-red/25 px-4 py-3 text-sm font-bold text-white">
                  {errors.form}
                </p>
              ) : null}

              <button
                type="button"
                onClick={addQuestion}
                className="w-full rounded-3xl border-2 border-dashed border-white/20 bg-white/[0.03] px-5 py-4 font-display text-lg font-bold text-white/85 transition hover:border-sun-400/60 hover:bg-white/[0.06] hover:text-white"
              >
                + Add question
              </button>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-white/50">
                <span>Each question: 2 to 4 answers and 1 correct answer</span>
                <span>
                  Time limit: {MIN_TIME_LIMIT}–{MAX_TIME_LIMIT} seconds (default 20s)
                </span>
              </div>
            </div>
          </>
        )}
      </main>

      {mode !== "local" && <div ref={footerRef} className="cq-editor-footer">
        <div className="cq-editor-footer-inner">
          <div className="cq-editor-status" data-error={status?.type === "error"}>
            {status ? (
              <p
                role={status.type === "error" ? "alert" : "status"}
                className={status.type === "error" ? "text-[#ffb3bf]" : "text-[#7ef0b0]"}
              >
                {status.text}
              </p>
            ) : dirty ? (
              <p className="text-sun-400" role="status"><span className="cq-action-full">Unsaved changes</span><span className="cq-action-short">Unsaved</span></p>
            ) : quizId ? (
              <p className="text-white/75" role="status"><span className="cq-action-full">All changes saved</span><span className="cq-action-short">Saved</span></p>
            ) : (
              <p className="text-white/75" role="status"><span className="cq-action-full">New quiz — not saved yet</span><span className="cq-action-short">New draft</span></p>
            )}
          </div>
          <div className="cq-editor-actions">
            {quizId ? (
              <DeleteQuizButton compact quizId={quizId} title={initial.title || title} disabled={saving} after={()=>{setDirty(false);router.replace("/classroom")}}/>
            ) : null}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              aria-label={saving ? "Saving…" : quizId ? "Save changes" : "Save quiz"}
              className="cq-editor-save"
            >
              {saving ? "Saving…" : <><span className="cq-action-full">{quizId ? "Save changes" : "Save quiz"}</span><span className="cq-action-short" aria-hidden="true">Save</span></>}
            </button>
          </div>
        </div>
      </div>}
    </>
  );
}