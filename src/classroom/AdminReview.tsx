import { useState, useEffect, useRef, type ReactNode } from "react";
import { db, type Question } from "./model";
import { ReviewPreview } from "./ReviewPreview";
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
  const [eligible, allow] = useState(false),
    [mine, show] = useState(false),
    [data, set] = useState<Mine>();
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [notice, say] = useState("");
  const [selected, pick] = useState<Revision>(),
    [reason, write] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    void review<boolean>("eligible")
      .then((ok) => {
        if (active) allow(ok === true);
      })
      .catch(() => {});
    const {
      data: { subscription },
    } = db().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") {
        allow(false);
        set(undefined);
        show(false);
        pick(undefined);
        write("");
        say("");
        warn("");
        dialog.current?.close();
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  if (!eligible) return <>{children}</>;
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
    if (busy || !selected || !reason.trim()) return;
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
      <div className="line">
        <h2>Admin Review</h2>
        <small>Owner admin</small>
      </div>
      <div className="review-tabs" role="group" aria-label="Review queues">
        <button
          disabled={busy}
          aria-pressed={!mine}
          onClick={() => show(false)}
        >
          Review queue ({count})
        </button>
        <button
          disabled={busy}
          aria-pressed={mine}
          onClick={() => {
            show(true);
            say("");
            void load();
          }}
        >
          My submissions
        </button>
      </div>
      {!mine ? (
        <>
          {!count && <p>No other submissions to review.</p>}
          {children}
        </>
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
                  {v.reported ? (
                    <p>Independent review required for an unresolved report.</p>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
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
