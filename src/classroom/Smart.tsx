"use client";
import { useState } from "react";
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
  library: Quiz[];
  existing: Question[];
  grade: string;
  append: (questions: Question[], grade?: string) => void;
  demo?: boolean;
};
export default function Smart({
  library,
  existing,
  grade,
  append,
  demo = false,
}: Props) {
  const [tab, choose] = useState(0),
    [source, write] = useState(demo ? example : ""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [message, say] = useState("");
  const [items, stage] = useState<Question[]>([]),
    [selected, pick] = useState<number[]>([]),
    [query, search] = useState("");
  const [settings, set] = useState<Settings>({
    kind: "Multiple choice",
    difficulty: "Medium",
    language: "English",
    grade,
    count: 5,
  });
  const used = new Set(existing.map((q) => normalize(q.text)));
  const bank = (tab === 2 ? library : [])
    .filter((q) => !q.archived)
    .flatMap((q) =>
      q.questions
        .filter((item) => !issue(item))
        .map((item) => ({ item, title: q.title, subject: q.subject })),
    )
    .filter((x) =>
      normalize(
        [x.item.text, x.title, x.subject, x.item.kind, x.item.difficulty].join(
          " ",
        ),
      ).includes(normalize(query)),
    );
  function preview(list: Question[], notes: string[] = []) {
    const seen = new Set(used);
    const unique = list.filter((q) => {
      const k = normalize(q.text);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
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
  function generate(ai: boolean) {
    return run(async () => {
      if (!source.trim() || source.trim().length < 30 || source.length > 24000)
        throw Error("Use 30–24,000 characters of lesson text.");
      if (
        !Number.isInteger(settings.count) ||
        settings.count < 1 ||
        settings.count > 15
      )
        throw Error("Choose 1–15 questions.");
      if (!ai) {
        const questions = localDrafts(source, settings);
        if (!questions.length)
          throw Error("Try a longer lesson with several complete sentences.");
        preview(questions, [
          "Local practice · Check each blank and answer against the lesson.",
        ]);
        return;
      }
      const response = await fetch("/api/quiz-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, source }),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "AI unavailable. Try local generation.");
      const questions: Question[] = [];
      for (const item of result.questions as Draft[]) {
        try {
          if (item.explanation.trim())
            questions.push(convert(item, settings.kind, settings.difficulty));
        } catch {
          continue;
        }
      }
      if (!questions.length)
        throw Error(
          "No valid questions returned. Try more lesson text or another format.",
        );
      preview(questions, ["AI draft · Verify every answer before hosting."]);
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
      <fieldset disabled={busy} className="stack">
        <div className="smart-tabs">
          {["Lesson", "Excel", "Question bank"].map((t, i) => (
            <button
              key={t}
              aria-pressed={tab === i}
              onClick={() => {
                if (tab === i) return;
                if (items.length && !confirm("Discard the current preview?"))
                  return;
                choose(i);
                stage([]);
                warn("");
                say("");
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
                accept=".pdf,.docx,.pptx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f)
                    void run(async () => {
                      const text = await (
                        await import("./lessonFiles")
                      ).readLesson(f);
                      write(text);
                      stage([]);
                      say(f.name + " · Text extracted on this device.");
                    });
                }}
              />
            </label>
            <small>
              Text-based PDF, Word (.docx) or PowerPoint (.pptx) · Up to 10 MB
            </small>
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
              Local practice uses lesson wording and source quotes. Difficulty
              adjusts choice count where possible. AI uses grade and difficulty,
              and can translate. Remove student information before sending
              lesson text to Vercel AI Gateway.
            </small>
            <div className="line">
              <button className="primary" onClick={() => generate(false)}>
                Generate locally
              </button>
              {demo ? (
                <a href="/classroom">Teacher sign-in for AI →</a>
              ) : (
                <button onClick={() => generate(true)}>Generate with AI</button>
              )}
            </div>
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
            <div className="bank-list">
              {bank.length ? (
                bank.map(({ title, item }, i) => {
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
                          {title} · {item.kind}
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
      {busy && <p role="status">Preparing questions…</p>}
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
            disabled={busy || !selected.length}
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
