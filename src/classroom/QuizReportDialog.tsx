"use client";

import { useEffect, useId, useRef, useState } from "react";
import { db } from "./model";
import { reportReasons, type ReportReason } from "./reportReasons";
import "./report-details.css";

export function QuizReportDialog({
  code,
  title,
  account,
  disabled = false,
  resumeFromSignIn = false,
}: {
  code: string;
  title: string;
  account?: string;
  disabled?: boolean;
  resumeFromSignIn?: boolean;
}) {
  const headingId = useId();
  const explanationHelpId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const flight = useRef(false);
  const generation = useRef(0);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sessionLost, setSessionLost] = useState(false);
  const [active, setActive] = useState(false);
  const resumed = useRef(false);
  const returnTo = "/library?report=" + encodeURIComponent(code) + "#quiz=" + encodeURIComponent(code);
  const loginHref = "/login?next=" + encodeURIComponent(returnTo);
  const trimmed = explanation.trim();
  const length = Array.from(trimmed).length;
  const formatError = /[<>]/.test(trimmed) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(trimmed)
    ? "Use plain text without markup or control characters."
    : /[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}/i.test(trimmed)
      ? "Remove email addresses and other personal information before submitting."
      : "";
  const valid = !!reason && length >= 10 && length <= 500 && !formatError;

  function clear() {
    setReason("");
    setExplanation("");
    setError("");
  }

  useEffect(() => {
    if (!resumeFromSignIn || !account || disabled || resumed.current) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("report") !== code) return;
    resumed.current = true;
    url.searchParams.delete("report");
    window.history.replaceState(window.history.state, "", url);
    setActive(true);
    dialog.current?.showModal();
  }, [account, code, disabled, resumeFromSignIn]);

  useEffect(() => {
    if (!account || !active) return;
    const { data: { subscription } } = db().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session?.user?.id && session.user.id !== account)) {
        generation.current++;
        flight.current = false;
        setBusy(false);
        setSessionLost(true);
        setNotice("");
        clear();
        dialog.current?.close();
      }
    });
    return () => {
      ++generation.current;
      subscription.unsubscribe();
    };
  }, [account, active]);

  async function submit() {
    if (!account || flight.current || !reason || !valid || sessionLost || !dialog.current?.open) return;
    const g = ++generation.current;
    flight.current = true;
    setBusy(true);
    setError("");
    try {
      // The server enforces the same allowlist, length and authenticated report contract.
      const { data, error: failure } = await db().rpc("quest_access", {
        op: "report",
        args: { code, reason, explanation: trimmed },
      });
      if (failure || data !== true) throw Error("Report was not accepted.");
      if (g !== generation.current) return;
      setNotice("Report submitted or already pending review.");
      clear();
      dialog.current?.close();
    } catch {
      if (g === generation.current) {
        setError("Couldn't submit the report. Check that your explanation is plain text with no personal information, or try again. Your draft is still here.");
      }
    } finally {
      if (g === generation.current) {
        flight.current = false;
        setBusy(false);
      }
    }
  }

  return <div className="cq-report-action-wrap">
    <button
      ref={button}
      type="button"
      className="cq-public-report-action"
      disabled={disabled || busy || sessionLost}
      onClick={() => {
        clear();
        setNotice("");
        setActive(true);
        dialog.current?.showModal();
      }}
    >Report quiz</button>
    {notice && <p className="cq-report-success" role="status">{notice}</p>}
    {sessionLost && <p role="status">Sign in again to report this quiz.</p>}
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      className="quest-modal cq-report-dialog"
      onCancel={event => { if (flight.current) event.preventDefault(); }}
      onClose={() => { setActive(false); clear(); button.current?.focus(); }}
    >
      <form className="cq-report-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
        <header className="cq-report-heading">
          <div className="cq-report-heading-top">
            <span className="cq-report-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 21V4m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/></svg></span>
            <div><small>PUBLIC QUIZ</small><h2 id={headingId}>Report a concern</h2></div>
          </div>
          <p className="cq-report-quiz-title">{title}</p>
          <p>Tell the review team what needs attention.</p>
        </header>
        {!account ? <div className="cq-report-signin">
          <p>Sign in to submit a report. Your account is used to prevent duplicate reports.</p>
          <div className="cq-report-submit-actions">
            <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            <a className="cq-report-signin-link" href={loginHref}>Sign in to report</a>
          </div>
        </div> : <>
        <label className="cq-report-field">
          <span>Reason <small>Required</small></span>
          <select
            required
            value={reason}
            disabled={busy}
            onChange={event => setReason(event.target.value as ReportReason | "")}
          >
            <option value="">Choose a reason</option>
            {Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="cq-report-field">
          <span>Explanation <small>Required</small></span>
          <textarea
            required
            minLength={10}
            rows={4}
            value={explanation}
            disabled={busy}
            aria-describedby={explanationHelpId}
            onChange={event => setExplanation(Array.from(event.target.value).slice(0, 500).join(""))}
            placeholder="Explain what you noticed and which part needs review."
          />
          <span className="cq-report-field-meta" id={explanationHelpId}>10–500 characters, plain text. <small>{length}/500</small></span>
        </label>
        {formatError && <p className="cq-report-error" role="status">{formatError}</p>}
        <p className="cq-report-privacy">Your identity isn't shown with this report. Avoid including personal information in your explanation.</p>
        {error && <p role="alert" className="cq-report-error">{error}</p>}
        <div className="cq-report-submit-actions">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="primary" disabled={busy || !valid}>{busy ? "Submitting…" : "Submit report"}</button>
        </div>
        </>}
      </form>
    </dialog>
  </div>;
}
