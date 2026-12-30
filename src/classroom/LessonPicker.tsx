"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  assemble,
  firstFit,
  formatRange,
  limit,
  parseRange,
  type Lesson,
} from "./lessonRange";
const count = (n: number) => n.toLocaleString("en-US");
const all = (n: number) => (n > 1 ? "1–" + n : n ? "1" : "");
export default function LessonPicker({
  lesson,
  replace,
  apply,
  cancel,
}: {
  lesson: Lesson;
  replace: boolean;
  apply: (text: string) => void;
  cancel: () => void;
}) {
  const { unit, units, name } = lesson;
  const id = useId();
  const [range, setRange] = useState(all(units.length));
  const [size, show] = useState(12);
  const [excerpt, edit] = useState<string | null>(null);
  const [preview, toggle] = useState(false);
  const heading = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const { chosen, error } = parseRange(range, units.length);
  const original = assemble(units, chosen);
  const text = excerpt ?? original;
  const valid = !error && text.trim().length >= 30 && text.length <= limit;
  const [expanded, expand] = useState(original.length > limit);
  const plural = unit + "s";
  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);
  function select(value: string) {
    setRange(value);
    edit(null);
  }
  function check(n: number) {
    const next = new Set(chosen);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    select(formatRange(next));
  }
  const blanks = Array.from(chosen).filter((n) => !units[n - 1]).length;
  return (
    <section className="lesson-picker" aria-label={"Choose " + plural}>
      <div className="lesson-file">
        <strong>{name}</strong>
        <span>
          {units.length} {units.length === 1 ? unit : plural}
        </span>
      </div>
      <div className="lesson-actions">
        <button
          type="button"
          ref={heading}
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => expand(!expanded)}
        >
          Choose {plural} {expanded ? "▴" : "▾"}
        </button>
        <button type="button" onClick={cancel}>
          Cancel import
        </button>
      </div>
      <div hidden={!expanded} id={id}>
        <div className="lesson-columns">
          <div>
            <label>
              {unit === "section"
                ? "Word sections"
                : unit === "slide"
                  ? "Slide numbers"
                  : "Page numbers"}
              <input
                value={range}
                aria-describedby={id + "-hint"}
                aria-invalid={!!error}
                onChange={(e) => select(e.target.value)}
                placeholder="2–5, 8, 12–14"
              />
            </label>
            <small id={id + "-hint"}>
              {unit === "section" ? "Sections group Word paragraphs. " : ""}Use
              commas or ranges, such as 2–5, 8.
            </small>
            {error && <p role="alert">{error}</p>}
            <div className="lesson-actions">
              <button type="button" onClick={() => select(all(units.length))}>
                Select all
              </button>
              <button type="button" onClick={() => select("")}>
                Clear
              </button>
              <button
                type="button"
                onClick={() => select(all(firstFit(units)))}
              >
                First {plural} that fit
              </button>
            </div>
            {firstFit(units) === 0 && (
              <small>
                The first {unit} is too long. Select it and edit an excerpt.
              </small>
            )}
            <div className="lesson-list" role="group" aria-label={plural}>
              {units.slice(0, size).map((value, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    aria-label={
                      unit +
                      " " +
                      (i + 1) +
                      " " +
                      (value.slice(0, 55) || "No readable text")
                    }
                    checked={chosen.has(i + 1)}
                    onChange={() => check(i + 1)}
                  />
                  <b>{i + 1}</b>
                  <span>{value.slice(0, 70) || "No readable text"}</span>
                  <small>{count(value.length)}</small>
                </label>
              ))}
              {size < units.length && (
                <button type="button" onClick={() => show(size + 12)}>
                  Show more {plural}
                </button>
              )}
            </div>
          </div>
          <div className="lesson-preview">
            <button
              className="preview-toggle"
              type="button"
              aria-expanded={preview}
              onClick={() => toggle(!preview)}
            >
              {preview ? "Hide preview" : "Preview text"}
            </button>
            <div className={preview || excerpt !== null ? "shown" : ""}>
              <label>
                {excerpt === null ? "Selected text" : "Edit excerpt"}
                <textarea
                  rows={10}
                  value={text}
                  readOnly={excerpt === null}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
            </div>
            {original.length > limit && (
              <button
                type="button"
                onClick={() => {
                  edit(excerpt === null ? original : null);
                  toggle(true);
                }}
              >
                {excerpt === null ? "Edit excerpt" : "Reset excerpt"}
              </button>
            )}
            {excerpt !== null && (
              <small>Changing the selection resets your excerpt.</small>
            )}
          </div>
        </div>
      </div>
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="lesson-count"
      >
        <strong>
          {chosen.size} {chosen.size === 1 ? unit : plural} selected ·{" "}
          {count(text.length)} / 24,000
        </strong>
        {blanks > 0 && <span> · {blanks} without readable text</span>}
        <div>
          {text.length > limit
            ? "Remove " +
              count(text.length - limit) +
              " characters to continue."
            : text.trim().length < 30
              ? "Select at least 30 characters."
              : count(limit - text.length) + " characters remaining"}
        </div>
      </div>
      <small>
        Only the selected text will go into the lesson. Re-import after reload.
      </small>
      <button
        className="primary"
        type="button"
        disabled={!valid}
        onClick={() => (replace ? confirm.current?.showModal() : apply(text))}
      >
        Use selected {plural}
      </button>
      <dialog
        ref={confirm}
        className="preview-confirm"
        aria-labelledby={id + "-title"}
      >
        <h3 id={id + "-title"}>Replace lesson text?</h3>
        <p>
          Your current lesson text will be replaced. Your questions and preview
          will stay.
        </p>
        <div className="lesson-actions">
          <button type="button" onClick={() => confirm.current?.close()}>
            Keep lesson
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              confirm.current?.close();
              apply(text);
            }}
          >
            Replace lesson
          </button>
        </div>
      </dialog>
    </section>
  );
}
