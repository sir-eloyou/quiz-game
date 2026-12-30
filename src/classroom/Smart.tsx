"use client";
import LessonPicker from "./LessonPicker";
import type { Lesson } from "./lessonRange";
import { chatPrompt, parseReply } from "./draftPrompt";
import { useLayoutEffect, useRef, useState } from "react";
import type {Staged} from "./creatorRecovery";
import { describe, issue, type Quiz, type Question } from "./model";
import {
  convert,
  formats,
  levels,
  normalize,
  localDrafts,
  type Draft,
  type Settings,
} from "./smart";
import "./smart.css";

const example =
  "Mars is called the Red Planet because iron oxides color its surface. Jupiter is the largest planet in our solar system. Mercury travels closest to the Sun. Saturn has bright rings made mostly of ice particles. Earth has one natural satellite called the Moon.";
type Props = {
  restored?:Staged;
  onStage?:(value?:Staged)=>void;
  library: Quiz[];
  existing: Question[];
  grade: string;
  append: (questions: Question[], grade?: string) => void;
  active?: boolean;
  demo?: boolean;
};
export default function Smart({
  restored,onStage,
  library,
  existing,
  grade,
  append,
  active = true,
  demo = false,
}: Props) {
  const secret = useRef<HTMLInputElement>(null);
  const confirmed = useRef<HTMLInputElement>(null);
  const [reply, paste] = useState("");
  const [manual, setManual] = useState("");
  const [tab, choose] = useState(restored?.tab??0),
    [source, write] = useState(demo ? example : ""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [message, say] = useState("");
  const [items, stage] = useState<Question[]>(restored?.items??[]),
    [selected, pick] = useState<number[]>(restored?.selected??[]),
    [query, search] = useState("");
  const [settings, set] = useState<Settings>(() => {
    const prior = restored?.settings;
    return {
      kind: prior && formats.includes(prior.kind) ? prior.kind : "Multiple choice",
      difficulty: prior && levels.includes(prior.difficulty) ? prior.difficulty : "Medium",
      language: prior?.language === "Filipino" ? "Filipino" : "English",
      grade: typeof prior?.grade === "string" ? prior.grade.slice(0, 50) : grade,
      count: prior && Number.isInteger(prior.count) && prior.count >= 1 && prior.count <= 15 ? prior.count : 5,
    };
  });
  useLayoutEffect(() => {
    onStage?.(items.length ? {items, selected, tab, settings} : undefined);
  }, [items, selected, tab, settings]);
  const [bankGrade, filterGrade] = useState("");
  const [bankLevel, filterLevel] = useState("");
  const [bankKind, filterKind] = useState("");
  const used = new Set(existing.map((q) => normalize(q.text)));
  const catalog = (tab === 2 ? library : [])
    .filter((q) => !q.archived)
    .flatMap((q) =>
      q.questions
        .filter((item) => !issue(item))
        .map((item) => ({
          item,
          title: q.title,
          subject: q.subject,
          grade: q.grade,
        })),
    );
  const bank = catalog
    .filter(
      ({ grade, item }) =>
        (!bankGrade || grade === bankGrade) &&
        (!bankLevel || (item.difficulty || "Standard") === bankLevel) &&
        (!bankKind || item.kind === bankKind),
    )
    .filter((x) =>
      normalize(
        [x.item.text, x.title, x.subject, x.item.kind, x.item.difficulty].join(
          " ",
        ),
      ).includes(normalize(query)),
    );
  const available = new Map<string, Question>();
  const staged = new Set(items.map((q) => normalize(q.text)));
  for (const { item } of bank) {
    const key = normalize(item.text);
    if (!used.has(key) && !staged.has(key) && !available.has(key))
      available.set(key, item);
  }
  const importTask = useRef<AbortController | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [documentLesson, selectLesson] = useState<Lesson | null>(null);
  const [importing, setImporting] = useState(false);
  function cancelImport() {
    importTask.current?.abort();
    importTask.current = null;
    setImporting(false);
    selectLesson(null);
    say("Import cancelled. Your lesson is unchanged.");
    upload.current?.focus();
  }
  useLayoutEffect(() => {
    if (!active) {
      selectLesson(null);
      setImporting(false);
    }
    return () => {
      importTask.current?.abort();
      importTask.current = null;
    };
  }, [active]);
  useLayoutEffect(() => {
    if (!active || !(documentLesson || importing)) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        cancelImport();
      }
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [active, documentLesson, importing]);

  async function importLesson(file: File) {
    importTask.current?.abort();
    const task = new AbortController();
    importTask.current = task;
    setImporting(true);
    selectLesson(null);
    say("");
    warn("");
    try {
      const { readLesson } = await import("./lessonFiles");
      const lesson = await readLesson(file, task.signal);
      if (!task.signal.aborted) selectLesson(lesson);
    } catch (error) {
      if (!task.signal.aborted) {
        warn(error instanceof Error && !/zip|compressed|archive/i.test(error.message)
          ? error.message : "Could not read this file. Check the format or export it again.");
      }
    } finally {
      if (importTask.current === task) {
        importTask.current = null;
        setImporting(false);
      }
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<(() => void) | null>(null);
  function replacePreview(apply: () => void) {
    if (!items.length) return apply();
    pending.current = apply;
    dialog.current?.showModal();
  }
  function preview(list: Question[], notes: string[] = []) {
    const seen = new Set(used);
    const unique = list.filter((q) => {
      const k = normalize(q.text);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (!unique.length) {
      say(list.length ? "All prompts already exist in the quiz. No changes made." :
        "No valid questions found. No changes made.");
      return;
    }
    replacePreview(() => {
      stage(unique);
      pick(unique.map((_, i) => i));
      const duplicates = list.length - unique.length;
      say(
        [
          unique.length + " ready for review",
          duplicates ? duplicates + " duplicate prompts skipped" : "",
          ...notes,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    });
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    say("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function review(raw: unknown[]) {
    const questions: Question[] = [];
    for (const entry of raw.slice(0, settings.count)) {
      try {
        const item = entry as Draft;
        if (!item.explanation.trim()) continue;
        questions.push(convert(item, settings.kind, settings.difficulty));
      } catch {
        continue;
      }
    }
    if (!questions.length)
      throw Error(
        "No valid questions. Check the format, answers and explanations.",
      );
    const skipped = raw.length - questions.length;
    preview(questions, [
      "Verify every answer before hosting.",
      ...(skipped ? [skipped + " invalid or extra items omitted"] : []),
    ]);
  }
  function generate(method: "local" | "gemini" | "copy" | "import") {
    return run(async () => {
      if (!source.trim() || source.trim().length < 30 || source.length > 24000)
        throw Error("Use 30–24,000 characters of lesson text.");
      if (
        !Number.isInteger(settings.count) ||
        settings.count < 1 ||
        settings.count > 15
      )
        throw Error("Choose 1–15 questions.");
      if (method === "copy") {
        const prompt = chatPrompt(settings, source);
        try {
          await navigator.clipboard.writeText(prompt);
          setManual("");
          say(
            "Prompt copied. Paste it into ChatGPT, then bring the reply back here.",
          );
        } catch {
          setManual(prompt);
          say("Select and copy the prompt below.");
        }
        return;
      }
      if (method === "import") {
        review(parseReply(reply));
        return;
      }
      if (method === "local") {
        const questions = localDrafts(source, settings);
        if (!questions.length)
          throw Error("Try a longer lesson with several complete sentences.");
        preview(questions, [
          "Local practice · Check each blank and answer against the lesson.",
        ]);
        return;
      }
      const key = secret.current?.value.trim();
      if (!key || !confirmed.current?.checked)
        throw Error(
          "Use a Gemini key with billing disabled and confirm the free tier.",
        );
      if (secret.current) secret.current.value = "";
      confirmed.current.checked = false;
      const response = await fetch("/api/quiz-draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-quiz-gemini-key": key,
          "x-quiz-free-tier": "confirmed",
        },
        redirect: "error",
        cache: "no-store",
        body: JSON.stringify({ ...settings, source }),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "AI unavailable. Try local generation.");
      review(result.questions);
    });
  }
  function update(i: number, change: Partial<Question>) {
    stage(items.map((q, j) => (i === j ? { ...q, ...change } : q)));
  }
  function insert() {
    const chosen = items.filter((_, i) => selected.includes(i));
    const seen = new Set(used);
    for (const item of chosen) {
      const key = normalize(item.text);
      if (issue(item) || !key) {
        warn("Check the selected questions and answer keys.");
        return;
      }
      if (seen.has(key)) {
        warn("Duplicate prompt. Edit or deselect it before adding.");
        return;
      }
      seen.add(key);
    }
    append(structuredClone(chosen), tab === 0 ? settings.grade : undefined);
    stage([]);
    pick([]);
    warn("");
    say(chosen.length + " questions added. Edit them below.");
  }
  return (
    <section className="smart sheet stack">
      <h2>Smart quiz creator</h2>
      <dialog ref={dialog} className="preview-confirm" aria-labelledby="replace-preview"
        aria-describedby="replace-description" onClose={() => { pending.current = null; }}>
        <h3 id="replace-preview">Replace current preview?</h3>
        <p id="replace-description">This clears your preview and its edits. Questions already in the quiz will stay.</p>
        <div className="line">
          <button type="button" onClick={() => dialog.current?.close()}>Keep preview</button>
          <button type="button" className="primary" onClick={() => {
            const apply = pending.current;
            pending.current = null;
            dialog.current?.close();
            apply?.();
          }}>Replace preview</button>
        </div>
      </dialog>
      {importing && (
        <div className="line">
          <span role="status">Reading lesson on this device…</span>
          <button type="button" onClick={cancelImport}>Cancel import</button>
        </div>
      )}
      <fieldset disabled={busy} className="stack">
        <div className="smart-tabs">
          {["Lesson", "Excel", "Question bank"].map((t, i) => (
            <button
              key={t}
              aria-pressed={tab === i}
              onClick={() => {
                if (tab === i) return;
                if (importing || documentLesson) cancelImport();
                replacePreview(() => {
                  choose(i);
                  stage([]);
                  pick([]);
                  warn("");
                  say("");
                });
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === 0 ? (
          <>
            <label>
              Upload a lesson
              <input
                type="file"
                ref={upload}
                accept=".pdf,.docx,.pptx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void importLesson(f);
                }}
              />
            </label>
            <small>
              Text-based PDF, Word (.docx) or PowerPoint (.pptx) · Up to 10 MB
            </small>
            {documentLesson && <LessonPicker
              lesson={documentLesson}
              replace={!!source.trim()}
              cancel={cancelImport}
              apply={text=>{
                write(text);
                selectLesson(null);
                say("Selection applied. Review the lesson before generating.");
                upload.current?.focus();
              }}
            />}
            <fieldset disabled={importing || !!documentLesson} className="stack">
            <label>
              Lesson text
              <textarea
                rows={5}
                placeholder="Paste a lesson or upload a file…"
                value={source}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <small>
              {source.length.toLocaleString()} / 24,000 characters
              {source.length > 24000
                ? " · Shorten the lesson to continue."
                : ""}
            </small>
            <div className="smart-inputs">
              <label>
                Grade level
                <input
                  maxLength={50}
                  placeholder="Grade 6"
                  value={settings.grade}
                  onChange={(e) => set({ ...settings, grade: e.target.value })}
                />
              </label>
              <label>
                Questions
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={settings.count || ""}
                  onChange={(e) => set({ ...settings, count: +e.target.value })}
                />
              </label>
              <label>
                Format
                <select
                  value={settings.kind}
                  onChange={(e) =>
                    set({
                      ...settings,
                      kind: e.target.value as Settings["kind"],
                    })
                  }
                >
                  {formats.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Difficulty
                <select
                  value={settings.difficulty}
                  onChange={(e) =>
                    set({ ...settings, difficulty: e.target.value })
                  }
                >
                  {levels.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Language
                <select
                  value={settings.language}
                  onChange={(e) =>
                    set({ ...settings, language: e.target.value })
                  }
                >
                  <option>English</option>
                  <option>Filipino</option>
                </select>
              </label>
            </div>
            <small>
              Local practice runs on this device. Remove student information
              before sharing lesson text with any AI service.
            </small>
            <button className="primary" onClick={() => generate("local")}>
              Generate locally
            </button>
            <details className="assistant-choice">
              <summary>Use ChatGPT · Copy and paste</summary>
              <div className="stack">
                <p>
                  Copy the lesson and settings into your own ChatGPT chat. Use a
                  free model and paste the JSON reply below. No API key or API
                  charge. Remove private student information before sharing.
                </p>
                <div className="line">
                  <button onClick={() => generate("copy")}>
                    Copy quiz prompt
                  </button>
                  <a
                    href="https://chatgpt.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open ChatGPT ↗
                  </a>
                </div>
                {manual && (
                  <textarea
                    aria-label="Quiz prompt"
                    readOnly
                    value={manual}
                    onFocus={(e) => e.target.select()}
                  />
                )}
                <label>
                  ChatGPT reply
                  <textarea
                    value={reply}
                    rows={4}
                    placeholder="Paste the JSON reply here"
                    onChange={(e) => paste(e.target.value)}
                  />
                </label>
                <button
                  disabled={!reply.trim()}
                  onClick={() => generate("import")}
                >
                  Review ChatGPT questions
                </button>
              </div>
            </details>
            {active && (
              <details
                className="assistant-choice"
                onToggle={(e) => {
                  if (!e.currentTarget.open) {
                    if (secret.current) secret.current.value = "";
                    if (confirmed.current) confirmed.current.checked = false;
                  }
                }}
              >
                <summary>Generate with Gemini · Free-tier key</summary>
                <div className="stack">
                  <p>
                    Gemini 3.1 Flash-Lite uses your Google project’s quota. Only
                    use a free-tier project with billing disabled. Google may
                    use free-tier content to improve its products.
                  </p>
                  {demo ? (
                    <a href="/classroom">
                      Sign in to the teacher desk to use Gemini →
                    </a>
                  ) : (
                    <>
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Google AI Studio keys ↗
                      </a>
                      <label>
                        Gemini API key
                        <input
                          ref={secret}
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="For this request only"
                        />
                      </label>
                      <small>
                        The server forwards your lesson and key to Google. The
                        app does not save the key. Up to 20 requests per teacher
                        per day.
                      </small>
                      <label>
                        <input ref={confirmed} type="checkbox" /> My Google
                        project is on the free tier with billing disabled.
                      </label>
                      <button onClick={() => generate("gemini")}>
                        Generate with Gemini
                      </button>
                    </>
                  )}
                </div>
              </details>
            )}
            </fieldset>
          </>
        ) : tab === 1 ? (
          <>
            <p>
              Download the template and replace the four sample questions. Use |
              between multiple answer letters or accepted spellings.
            </p>
            <button
              onClick={() =>
                run(async () => {
                  await (await import("./lessonFiles")).template();
                })
              }
            >
              Download Excel template
            </button>
            <label>
              Import questions (.xlsx)
              <input
                type="file"
                accept=".xlsx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f)
                    void run(async () => {
                      const { questions, errors } = await (
                        await import("./lessonFiles")
                      ).readSheet(f);
                      preview(questions);
                      warn(errors.join("\n"));
                    });
                }}
              />
            </label>
            <small>
              Up to 200 questions · Invalid rows are excluded for correction.
            </small>
          </>
        ) : (
          <>
            <p>
              Reuse questions from your saved quizzes. Copies can be edited
              independently.
            </p>
            <input
              aria-label="Search question bank"
              placeholder="Search subject, quiz or question"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="bank-filters">
              <label>
                Grade
                <select
                  value={bankGrade}
                  onChange={(e) => filterGrade(e.target.value)}
                >
                  <option value="">All grades</option>
                  {[...new Set(catalog.map((x) => x.grade).filter(Boolean))]
                    .sort((a, b) =>
                      a.localeCompare(b, undefined, { numeric: true }),
                    )
                    .map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                </select>
              </label>
              <label>
                Difficulty
                <select
                  value={bankLevel}
                  onChange={(e) => filterLevel(e.target.value)}
                >
                  <option value="">All levels</option>
                  {[...levels, "Standard"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Question type
                <select
                  value={bankKind}
                  onChange={(e) => filterKind(e.target.value)}
                >
                  <option value="">All types</option>
                  {[...new Set(catalog.map((x) => x.item.kind))]
                    .sort()
                    .map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                </select>
              </label>
            </div>
            <div className="line">
              <span role="status">
                {bank.length} matching · {available.size} new
              </span>
              <button
                type="button"
                onClick={() => {
                  search("");
                  filterGrade("");
                  filterKind("");
                  filterLevel("");
                }}
              >
                Reset filters
              </button>
              <button
                type="button"
                disabled={!available.size}
                onClick={() => {
                  const batch = structuredClone([...available.values()]);
                  stage([...items, ...batch]);
                  pick([...selected, ...batch.map((_, i) => items.length + i)]);
                }}
              >
                Review all new ({available.size})
              </button>
            </div>
            <div className="bank-list">
              {bank.length ? (
                bank.map(({ title, item, grade }, i) => {
                  const disabled =
                    used.has(normalize(item.text)) ||
                    items.some(
                      (q) => normalize(q.text) === normalize(item.text),
                    );
                  return (
                    <button
                      disabled={disabled}
                      key={i}
                      onClick={() => {
                        stage([...items, structuredClone(item)]);
                        pick([...selected, items.length]);
                      }}
                    >
                      <span>
                        <small>
                          {[title, grade, item.kind, item.difficulty]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        {item.text}
                      </span>
                      {disabled ? "Added" : "＋"}
                    </button>
                  );
                })
              ) : (
                <p>No matching questions.</p>
              )}
            </div>
          </>
        )}
      </fieldset>
      {busy && !importing && <p role="status">Preparing questions…</p>}
      {error && (
        <p role="alert" className="whitespace-pre-line">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {!!items.length && (
        <>
          <div className="line">
            <h3>Review questions</h3>
            <button
              onClick={() =>
                pick(selected.length ? [] : items.map((_, i) => i))
              }
            >
              {selected.length ? "Clear selection" : "Select all"}
            </button>
          </div>
          <div className="draft-list stack">
            {items.map((q, i) => (
              <article className="option stack" key={i}>
                <label>
                  <input
                    type="checkbox"
                    checked={selected.includes(i)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...selected, i]
                          : selected.filter((n) => n !== i),
                      )
                    }
                  />{" "}
                  {i + 1}. {q.kind} · {q.difficulty || "Standard"}
                </label>
                <textarea
                  rows={2}
                  aria-label={"Prompt " + (i + 1)}
                  value={q.text}
                  onChange={(e) => update(i, { text: e.target.value })}
                />
                {!!q.options.length && (
                  <p>{q.options.map((o) => o.text || "Image").join(" · ")}</p>
                )}
                <b className="gold">
                  Answer ·{" "}
                  {describe(q, q.key) || "Ungraded or ordered activity"}
                </b>
                <textarea
                  rows={2}
                  aria-label={"Explanation " + (i + 1)}
                  placeholder="Explanation"
                  value={q.note}
                  onChange={(e) => update(i, { note: e.target.value })}
                />
              </article>
            ))}
          </div>
          <button
            disabled={busy || importing || !!documentLesson || !selected.length}
            className="primary"
            onClick={insert}
          >
            Add to quiz ({selected.length})
          </button>
        </>
      )}
    </section>
  );
}
