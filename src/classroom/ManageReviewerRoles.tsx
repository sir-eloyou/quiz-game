import { useEffect, useRef, useState } from "react";
import { db } from "./model";

type Lookup = { available: false } | { available: true; reviewer: boolean; grantEligible: boolean; snapshot: string };
type History = { id: string; target: string; time: string; action: "grant" | "revoke"; reason: string };
async function request<T>(op: string, args: object = {}): Promise<T> {
  const { data, error } = await db().rpc("quest_manage_reviewers", { op, args });
  if (error) throw Error(error.message);
  return data;
}
export function ManageReviewerRoles() {
  const [email, setEmail] = useState(""), [found, setFound] = useState<Lookup>(), [target, setTarget] = useState("");
  const [history, setHistory] = useState<History[]>(), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [reason, setReason] = useState("");
  const [action, setAction] = useState<"grant" | "revoke">();
  const dialog = useRef<HTMLDialogElement>(null), mounted = useRef(true), pending = useRef(false);
  async function loadHistory() {
    try {
      const h = await request<History[]>("history");
      if (mounted.current) setHistory(h);
    } catch { if (mounted.current) setError("Role history unavailable. Please retry."); }
  }
  useEffect(() => { mounted.current = true; void loadHistory(); return () => { mounted.current = false; }; }, []);
  async function lookup() {
    if (pending.current || !email.trim()) return;
    pending.current = true; setBusy(true); setError(""); setNotice(""); setFound(undefined);
    const exact = email.trim();
    try {
      const r = await request<Lookup>("lookup", { email: exact });
      if (mounted.current) { setTarget(exact); setFound(r); }
    } catch (e) { if (mounted.current) setError((e as Error).message); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function confirm() {
    if (pending.current || !found?.available || !action || !reason.trim()) return;
    pending.current = true; setBusy(true); setError("");
    try {
      const r = await request<{ changed: boolean; reviewer: boolean }>(action, { email: target, snapshot: found.snapshot, reason: reason.trim() });
      if (!mounted.current) return;
      if (!r.changed) throw Error("Account or role unavailable. Look up again.");
      setNotice(action === "grant" ? "Reviewer assigned. Audit saved." : "Reviewer access removed. Audit saved.");
      dialog.current?.close(); setFound(undefined); setTarget(""); setEmail("");
      await loadHistory();
    } catch (e) { if (mounted.current) setError((e as Error).message); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  return <section className="stack" aria-label="Manage reviewer roles">
    <div className="line"><h3>Manage roles</h3><small>Master Admin only</small></div>
    <p>Assign or remove ordinary reviewers for existing verified accounts. Reviewers can moderate other creators’ public quiz submissions and reports. They cannot grant roles, self-resolve reports, or become Master Admin.</p>
    {notice && <p role="status">{notice}</p>}
    {error && !action && <p role="alert">{error}</p>}
    <form className="review-card stack master-role-lookup" onSubmit={e => { e.preventDefault(); void lookup(); }}>
      <label>Exact account email
        <input type="email" autoComplete="off" spellCheck={false} required maxLength={254} value={email} disabled={busy}
          onChange={e => { setEmail(e.target.value); setFound(undefined); setTarget(""); setNotice(""); }} placeholder="name@example.com" />
      </label>
      <button type="submit" disabled={busy || !email.trim()}>{busy && !action ? "Checking…" : "Find verified account"}</button>
      <small>No user directory or partial email search.</small>
    </form>
    {found?.available === false && <p role="status">No eligible account or reviewer found for that exact email. Master Admin cannot be targeted.</p>}
    {found?.available && <article className="review-card stack">
      <div className="master-card-meta"><span className="master-report-badge">{found.reviewer ? "Current reviewer" : "Verified account"}</span></div>
      <strong className="master-target">{target}</strong>
      <button type="button" className={found.reviewer ? "" : "primary"} disabled={busy || (!found.reviewer && !found.grantEligible)}
        onClick={() => { setAction(found.reviewer ? "revoke" : "grant"); setReason(""); setError(""); dialog.current?.showModal(); }}>
        {found.reviewer ? "Remove reviewer access" : "Assign reviewer"}
      </button>
    </article>}
    <details className="review-history">
      <summary>Role change history ({history?.length ?? "…"})</summary>
      <p>Latest 100 saved decisions by Master Admin. Account email is masked in history.</p>
      {!history?.length && <p>No role changes recorded.</p>}
      {history?.map(h => <article key={h.id}><strong>{h.target}</strong><p>{h.action === "grant" ? "Reviewer assigned" : "Reviewer revoked"} · Master Admin · {new Date(h.time).toLocaleString()}</p><p className="master-response">{h.reason}</p></article>)}
      <button type="button" disabled={busy} onClick={() => void loadHistory()}>Refresh history</button>
    </details>
    <dialog ref={dialog} className="quest-modal" aria-labelledby="role-heading" onCancel={e => { if (busy) e.preventDefault(); }}
      onClose={() => { setAction(undefined); setReason(""); setError(""); }}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void confirm(); }}>
        <h2 id="role-heading">{action === "revoke" ? "Remove reviewer access?" : "Assign reviewer?"}</h2>
        <strong className="master-target">{target}</strong>
        <p>{action === "revoke" ? "This removes future reviewer access immediately. It does not change the person’s account or existing quizzes." : "This grants ordinary independent moderation only. Master Admin access, role management and your own-quiz resolution ability stay with you."}</p>
        <label>Reason for role change
          <textarea required rows={3} maxLength={500} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} placeholder="Why should this role change?" />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="line"><button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={busy || !reason.trim()}>{busy ? "Saving…" : action === "revoke" ? "Confirm removal" : "Confirm reviewer"}</button></div>
      </form>
    </dialog>
  </section>;
}
