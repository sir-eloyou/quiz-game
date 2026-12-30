import { useState, useEffect, useRef, type ReactNode } from "react";
import { db, type Question } from "./model";
import {StudyGuideReview} from "./StudyGuideReview";
import { ReviewPreview } from "./ReviewPreview";
import { MasterAdminReports, masterReportRequest, type MasterReportInbox } from "./MasterAdminReports";
import { ManageReviewerRoles } from "./ManageReviewerRoles";
import { AdminHistory } from "./AdminHistory";
import "./admin-review.css";

type Revision = {
  title: string;
  code: string;
  questions: Question[];
  created: string;
  reported: boolean;
};
type Mine = {
  pending: Revision[];
  history: {
    title: string;
    time: string;
    revision: string;
    reason: string;
    decision: string;
  }[];
};
async function review<T>(op: string, args: object = {}): Promise<T> {
  const { data, error } = await db().rpc("quest_owner_review", { op, args });
  if (error) throw Error(error.message);
  return data;
}
export function AdminReview({
  children,
  count,
  refresh,
}: {
  children: ReactNode;
  count: number;
  refresh: () => Promise<void>;
}) {
  const [tab, show] = useState<"queue" | "mine" | "reports" | "roles" | "history">("queue"),
    [data, set] = useState<Mine>();
  const [reports, setReports] = useState<MasterReportInbox>();
  const [reviewTarget, setReviewTarget] = useState("");
  const [studyReviewed,setStudyReviewed]=useState<Set<string>>(new Set());
  const [reportsBusy, setReportsBusy] = useState(false);
  const [reportsError, setReportsError] = useState(false);
  const reportGeneration = useRef(0);
  async function loadReports() {
    const generation = ++reportGeneration.current;
    setReportsBusy(true);
    setReportsError(false);
    try {
      const result = await masterReportRequest<MasterReportInbox>("inbox");
      if (generation === reportGeneration.current) setReports(result);
    } catch {
      if (generation === reportGeneration.current) {
        setReports(undefined);
        setReportsError(true);
      }
    } finally {
      if (generation === reportGeneration.current) setReportsBusy(false);
    }
  }
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [notice, say] = useState("");
  const [selected, pick] = useState<Revision>(),
    [reason, write] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const {
      data: { subscription },
    } = db().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        set(undefined);
        show("queue");
        reportGeneration.current++;
        setReports(undefined);
        setReportsBusy(false);
        setReportsError(false);
        setReviewTarget("");
        pick(undefined);
        write("");
        say("");
        warn("");
        dialog.current?.close();
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    void loadReports();
    return () => { reportGeneration.current++; };
  }, [count]);
  useEffect(() => {
    if (tab !== "queue" || !reviewTarget) return;
    const item = document.getElementById("review-" + reviewTarget);
    if (item instanceof HTMLDetailsElement) {
      item.open = true;
      item.scrollIntoView({ block: "nearest" });
      item.querySelector("summary")?.focus();
    }
    setReviewTarget("");
  }, [tab, reviewTarget, children]);
  async function load() {
    wait(true);
    warn("");
    set(undefined);
    try {
      set(await review<Mine>("mine"));
    } catch {
      warn("Cannot load your submissions. Check your access and retry.");
    } finally {
      wait(false);
    }
  }
  async function publish() {
    if (busy || !selected || !reason.trim() || !studyReviewed.has(selected.code)) return;
    wait(true);
    warn("");
    say("");
    try {
      await review("publish", { code: selected.code, reason: reason.trim() });
    } catch (e) {
      warn((e as Error).message);
      wait(false);
      return;
    }
    dialog.current?.close();
    say(selected.title + " published.");
    set(undefined);
    try {
      await Promise.all([review<Mine>("mine").then(set), refresh()]);
    } catch {
      warn("Published. Reload the library for the latest list.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="sheet stack admin-review" id="admin-review">
      <div className="review-layout"><nav className="review-tabs" role="group" aria-label="Review queues">
        <button
          disabled={busy}
          aria-pressed={tab === "queue"}
          onClick={() => show("queue")}
        >
          Review queue ({count})
        </button>
        <button
          disabled={busy}
          aria-pressed={tab === "mine"}
          onClick={() => {
            show("mine");
            say("");
            void load();
          }}
        >
          My submissions
        </button>
        <button
          disabled={busy}
          aria-pressed={tab === "reports"}
          onClick={() => {
            show("reports");
            void loadReports();
          }}
        >
          Master Admin Reports{reports ? " (" + reports.reports.reduce((sum, r) => sum + r.reportCount, 0) + ")" : ""}
        </button>
        <button disabled={busy} aria-pressed={tab === "roles"} onClick={() => { show("roles"); say(""); }}>Manage roles</button>
        <button disabled={busy} aria-pressed={tab === "history"} onClick={() => show("history")}>History</button>
      </nav><div className="review-body stack">
      {tab === "queue" ? (
        <>
          {children}
        </>
      ) : tab === "reports" ? (
        <MasterAdminReports inbox={reports} loading={reportsBusy} failed={reportsError} reload={loadReports}
          reviewOther={async code => { await refresh(); setReviewTarget(code); show("queue"); }} />
      ) : tab === "roles" ? (
        <ManageReviewerRoles />
      ) : tab === "history" ? (
        <AdminHistory />
      ) : (
        <>
          {notice && <p role="status">{notice}</p>}
          {error && !selected && <p role="alert">{error}</p>}
          {busy && !selected && <p role="status">Loading…</p>}
          {data && (
            <>
              <div className="line">
                <h3>Pending · {data.pending.length}</h3>
                <button disabled={busy} onClick={load}>
                  Refresh
                </button>
              </div>
              {!data.pending.length && <p>No pending submissions.</p>}
              {data.pending.map((v) => (
                <article className="review-card stack" key={v.code}>
                  <div className="line">
                    <small>{v.questions.length} questions</small>
                    <small>Revision {v.code.slice(0, 8)}</small>
                  </div>
                  <h3>{v.title}</h3>
                  <details>
                    <summary>Preview questions &amp; answers</summary>
                    <ReviewPreview questions={v.questions} />
                  </details>
                  <StudyGuideReview code={v.code} onReviewed={()=>setStudyReviewed(prev=>new Set(prev).add(v.code))}/>
                  {!studyReviewed.has(v.code)&&<small>Check the exact Study Guide (or confirm none) before publishing.</small>}
                  {v.reported ? (
                    <p>Resolve active reports before publishing. Open Master Admin Reports.</p>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy||!studyReviewed.has(v.code)}
                      onClick={() => {
                        pick(v);
                        write("");
                        warn("");
                        dialog.current?.showModal();
                      }}
                    >
                      Approve &amp; publish
                    </button>
                  )}
                </article>
              ))}
              <details className="review-history">
                <summary>My approval history ({data.history.length})</summary>
                {data.history.map((h) => (
                  <article key={h.revision}>
                    <strong>{h.title}</strong>
                    <p>
                      Approved · {new Date(h.time).toLocaleString()} · Revision{" "}
                      {h.revision.slice(0, 8)}
                    </p>
                    <p>{h.reason}</p>
                  </article>
                ))}
                {!data.history.length && <p>No owner approvals yet.</p>}
              </details>
            </>
          )}
        </>
      )}
      </div></div>
      <dialog
        ref={dialog}
        className="quest-modal"
        aria-labelledby="publish-heading"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          pick(undefined);
          write("");
          warn("");
        }}
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <h2 id="publish-heading">Publish your quiz?</h2>
          <strong>{selected?.title}</strong>
          <p>
            This version will be public, including for guests. It replaces
            earlier links, class assignments and published versions of this
            quiz.
          </p>
          <label>
            Review reason
            <textarea
              required
              maxLength={500}
              rows={3}
              value={reason}
              disabled={busy}
              onChange={(e) => write(e.target.value)}
              placeholder="What did you check?"
            />
          </label>
          <small>Your decision and reason will be recorded.</small>
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button className="primary" disabled={busy || !reason.trim()}>
              {busy ? "Publishing…" : "Confirm publication"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
