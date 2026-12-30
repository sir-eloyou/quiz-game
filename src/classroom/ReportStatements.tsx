"use client";

import { useEffect, useRef, useState } from "react";
import { db } from "./model";
import { reportReasons, type ReportReason } from "./reportReasons";
import "./report-details.css";

type Statement = {
  reportId: string;
  reason: ReportReason | null;
  explanation: string | null;
  reportedAt: string | null;
};

function reasonLabel(reason: Statement["reason"]) {
  return reason && Object.prototype.hasOwnProperty.call(reportReasons, reason)
    ? reportReasons[reason] : "Reason not provided";
}

function reportDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : null;
}

// Never send these details to unsigned users or ordinary creators. The backend
// verifies the actual session and role for every request. Only these four fields
// are selected from the response; no identity fields are used or rendered.
export function ReportStatements({
  code,
  resolutionId,
  refreshKey = 0,
}: {
  code: string;
  resolutionId?: string;
  refreshKey?: number | string | object;
}) {
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [statements, setStatements] = useState<Statement[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const generation = useRef(0);

  useEffect(() => {
    if (!open) return;
    const g = ++generation.current;
    setStatements([]);
    setState("loading");
    void (async () => {
      try {
        const { data, error } = await db().rpc("quest_report_statements", {
          op: resolutionId ? "history" : "active",
          args: resolutionId ? { id: resolutionId } : { code },
        });
        if (error || !Array.isArray(data)) throw Error("Report statements unavailable");
        // View only approved fields even if the server includes additional properties.
        const rows = data.map((entry: Statement) => ({
          reportId: entry.reportId,
          reason: entry.reason,
          explanation: entry.explanation,
          reportedAt: entry.reportedAt,
        }));
        if (g === generation.current) {
          setStatements(rows);
          setState("ready");
        }
      } catch {
        if (g === generation.current) setState("error");
      }
    })();
    return () => { generation.current++; };
  }, [open, code, resolutionId, refreshKey, retry]);

  useEffect(() => {
    const { data: { subscription } } = db().auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT") {
        generation.current++;
        setStatements([]);
        setOpen(false);
        setState("loading");
      }
    });
    return () => { subscription.unsubscribe(); };
  }, []);

  return <details
    className="cq-report-statements"
    open={open}
    onToggle={event => {
      const isOpen = event.currentTarget.open;
      if (isOpen !== open) {
        if (isOpen) setState("loading");
        else { generation.current++; setStatements([]); }
        setOpen(isOpen);
      }
    }}
  >
    <summary>{resolutionId ? "View original statements" : "View report statements"}</summary>
    {open && <div className="cq-report-statement-list">
      <small>Edition {code.slice(0, 8)} · Reporter identities are not shown.</small>
      {state === "loading" && <p role="status">Loading report statements…</p>}
      {state === "error" && <div className="stack"><p role="alert">Report statements unavailable.</p><button type="button" onClick={() => setRetry(value => value + 1)}>Retry statements</button></div>}
      {state === "ready" && !statements.length && <p>No report statements found. Refresh the review queue to check its current status.</p>}
      {state === "ready" && statements.map((statement, index) =>
        <article className="cq-report-statement" key={statement.reportId || index}>
          <div className="cq-report-statement-meta">
            <strong>Report {index + 1}</strong>
            {reportDate(statement.reportedAt) && <small>{reportDate(statement.reportedAt)}</small>}
          </div>
          <small className="cq-report-reason">{reasonLabel(statement.reason)}</small>
          <p className="cq-report-explanation">{statement.explanation || "No explanation provided."}</p>
        </article>
      )}
    </div>}
  </details>;
}
