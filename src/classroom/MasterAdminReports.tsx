import { useEffect, useRef, useState } from "react";
import { db } from "./model";
import { ReportStatements } from "./ReportStatements";

export type MasterReport = {
  code: string; title: string; questionCount: number; reportCount: number;
  mine: boolean; snapshot: string | null;
};
type ReportHistory = {
  id: string; code: string; title: string; time: string; reportCount: number; mine: boolean;
  response: string | null; decision: "owner-addressed" | "independent-dismissed" | "independent-unpublished";
};
export type MasterReportInbox = { reports: MasterReport[]; history: ReportHistory[]; historyLimit: number };
export async function masterReportRequest<T>(op: string, args: object = {}): Promise<T> {
  const { data, error } = await db().rpc("quest_master_reports", { op, args });
  if (error) throw Error(error.message);
  return data;
}
export function MasterAdminReports({ inbox, loading, failed, reload, reviewOther }: {
  inbox?: MasterReportInbox; loading: boolean; failed: boolean; reload: () => Promise<void>; reviewOther: (code: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<MasterReport>();
  const [response, write] = useState("");
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [notice, say] = useState("");
  const inFlight = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const activeCount = inbox?.reports.reduce((sum, row) => sum + row.reportCount, 0);
  async function resolve() {
    if (inFlight.current || !selected?.mine || !selected.snapshot || !response.trim()) return;
    inFlight.current = true; wait(true); warn(""); say("");
    try {
      const result = await masterReportRequest<{ resolved: number }>("resolve", {
        code: selected.code, snapshot: selected.snapshot, response: response.trim(),
      });
      if (!mounted.current) return;
      if (!result?.resolved) throw Error("No reports were resolved. Refresh to check their status.");
      const title = selected.title;
      dialog.current?.close();
      say(title + ": " + result.resolved + " report" + (result.resolved === 1 ? "" : "s") + " addressed. Audit saved.");
      await reload();
    } catch (e) {
      if (mounted.current) warn((e as Error).message);
    } finally {
      inFlight.current = false;
      if (mounted.current) wait(false);
    }
  }
  async function openIndependent(code: string) {
    if (inFlight.current) return;
    inFlight.current = true; wait(true); warn("");
    try { await reviewOther(code); }
    catch { if (mounted.current) warn("Cannot load the independent review queue. Refresh and retry."); }
    finally { inFlight.current = false; if (mounted.current) wait(false); }
  }
  return <section className="stack" aria-label="Master Admin Reports">
    <div className="line">
      <h3>Master Admin Reports</h3>
      <button type="button" onClick={() => void reload()} disabled={loading || busy}>Refresh</button>
    </div>
    <p>Reports on all published quizzes arrive here. Reporters stay private. Own-quiz resolutions require a written response; reports from other creators follow the independent review queue.</p>
    {notice && <p role="status">{notice}</p>}
    {error && !selected && <p role="alert">{error}</p>}
    {loading && <p role="status">Loading reports…</p>}
    {failed && <p role="alert">Reports are unavailable. Refresh to retry. No report has been changed.</p>}
    {inbox && !failed && <>
      <div className="master-summary">
        <div><strong>{activeCount}</strong><small>Active reports</small></div>
        <div><strong>{inbox.reports.filter(v => v.mine).length}</strong><small>My quizzes</small></div>
        <div><strong>{inbox.reports.filter(v => !v.mine).length}</strong><small>Other quizzes</small></div>
      </div>
      {!inbox.reports.length && <p>No active public quiz reports.</p>}
      {inbox.reports.map(v => <article className="review-card stack" key={v.code}>
        <div className="master-card-meta">
          <span className={"master-report-badge" + (v.mine ? " is-own" : "")}>{v.mine ? "My public quiz" : "Other creator"}</span>
          <small>{v.questionCount} {v.questionCount === 1 ? "question" : "questions"} · Edition {v.code.slice(0,8)}</small>
        </div>
        <h3>{v.title}</h3>
        <p><strong>{v.reportCount} active {v.reportCount === 1 ? "report" : "reports"}</strong> · {v.mine ? "Written response required" : "Independent review"}</p>
        <ReportStatements code={v.code} refreshKey={v} />
        <a href={"/library?reported=1#quiz=" + encodeURIComponent(v.code)}>Open published quiz →</a>
        {v.mine ? <button className="primary" type="button" disabled={busy || loading || !v.snapshot}
          onClick={() => { select(v); write(""); warn(""); dialog.current?.showModal(); }}>Resolve with response</button>
          : <button type="button" disabled={busy || loading} onClick={() => void openIndependent(v.code)}>Review in queue →</button>}
      </article>)}
      <details className="review-history">
        <summary>Report resolution history ({inbox.history.length})</summary>
        <p>Original reports are retained. Latest {inbox.historyLimit} decisions shown.</p>
        {!inbox.history.length && <p>No report decisions yet.</p>}
        {inbox.history.map(h => <article key={h.id}>
          <strong>{h.title}</strong>
          <p>{h.mine ? "My quiz" : "Other creator"} · {h.decision === "owner-addressed" ? "Owner response saved" : h.decision === "independent-dismissed" ? "Independently dismissed" : "Independently unpublished"} · {h.reportCount} {h.reportCount === 1 ? "report" : "reports"}</p>
          <small>{new Date(h.time).toLocaleString()} · Edition {h.code.slice(0,8)}</small>
          {h.response && <p className="master-response">{h.response}</p>}
          <ReportStatements code={h.code} resolutionId={h.id} />
        </article>)}
      </details>
    </>}
    <dialog ref={dialog} className="quest-modal" aria-labelledby="resolve-heading" onCancel={e => { if (busy) e.preventDefault(); }}
      onClose={() => { select(undefined); write(""); warn(""); }}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void resolve(); }}>
        <h2 id="resolve-heading">Resolve your quiz reports?</h2>
        <strong>{selected?.title}</strong>
        <p>This addresses the {selected?.reportCount} current {selected?.reportCount === 1 ? "report" : "reports"} on this edition. It will not change or republish the quiz. Original reports and your response stay in the audit history. New reports reopen the issue.</p>
        <label>Written response
          <textarea required maxLength={500} rows={4} value={response} disabled={busy}
            onChange={e => write(e.target.value)} placeholder="What did you review and how was the issue addressed?" />
        </label>
        <small>{response.length}/500 · Required</small>
        {error && <p role="alert">{error}</p>}
        <div className="line">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={busy || !response.trim()}>{busy ? "Saving…" : "Confirm resolution"}</button>
        </div>
      </form>
    </dialog>
  </section>;
}
