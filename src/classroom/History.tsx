import { useEffect, useRef, useState, type ReactNode } from "react";
import { db, type Game } from "./model";
import { ResultNumbers } from "./ResultStats";

export type Summary = Pick<
  Game,
  "code" | "created" | "phase" | "guest_room"
> & {
  title: string;
  subject: string;
  className: string;
  questions: number;
  racing?: boolean;
  teamCount?: number;
  count: number;
  enrolled: number;
  total: number;
  correct: number;
};
type Cursor = Pick<Summary, "created" | "code">;
type Page = { rows: Summary[]; more: boolean };

export function History({
  archived,
  revision,
  busy,
  open,
  archive,
  remove,
  choose,
}: {
  archived: boolean;
  revision: number;
  busy: boolean;
  open: (code: string) => void;
  archive: (g: Summary) => void;
  remove: (g: Summary) => ReactNode;
  choose: () => void;
}) {
  const [query, type] = useState(""),
    [status, filter] = useState(""),
    [search, apply] = useState("");
  const [pages, move] = useState<Cursor[]>([]);
  const [data, show] = useState<Page>(),
    [error, warn] = useState(""),
    [retry, refresh] = useState(0);
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    if (query.trim() === search) return;
    const timer = setTimeout(() => {
      move([]);
      apply(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query, search]);
  useEffect(() => {
    const controller = new AbortController();
    const last = pages.at(-1);
    show(undefined);
    warn("");
    async function load() {
      const { data, error } = await db()
        .rpc("quest_history", {
          archived_only: archived,
          search_text: search,
          status_filter: status,
          before_time: last?.created ?? null,
          before_code: last?.code ?? null,
        })
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error || !data) {
        warn("Game results could not be loaded. Please try again.");
        return;
      }
      if (!data.rows.length && pages.length) move(pages.slice(0, -1));
      else show(data);
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        warn("Unable to load results. Check your connection.");
    });
    return () => controller.abort();
  }, [archived, revision, search, status, pages, retry]);
  function navigate(next: Cursor[]) {
    move(next);
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "start" });
  }
  const controls =
    data && (data.more || pages.length > 0) ? (
      <div className="line history-pages">
        <button
          disabled={!pages.length || busy}
          onClick={() => navigate(pages.slice(0, -1))}
        >
          ← Newer
        </button>
        <strong>Page {pages.length + 1}</strong>
        <button
          disabled={!data.more || busy}
          onClick={() => {
            const { created, code } = data.rows.at(-1)!;
            navigate([...pages, { created, code }]);
          }}
        >
          Older →
        </button>
      </div>
    ) : null;
  return (
    <section
      className="stack history-list"
      aria-label="Game results"
      ref={top}
      tabIndex={-1}
    >
      <div className="sheet stack">
        <h2>{archived ? "Archived game results" : "Game history"}</h2>
        <div className="line">
          <label>
            Search results
            <input
              type="search"
              placeholder="Quiz, subject, class or PIN"
              value={query}
              maxLength={100}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <label>
            Game status
            <select
              value={status}
              onChange={(e) => {
                move([]);
                filter(e.target.value);
              }}
            >
              <option value="">All games</option>
              <option value="finished">Finished</option>
              <option value="active">In progress</option>
            </select>
          </label>
          {(query || status) && (
            <button
              onClick={() => {
                type("");
                apply("");
                filter("");
                move([]);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        {error ? (
          <div role="alert">
            {error} <button onClick={() => refresh(retry + 1)}>Retry</button>
          </div>
        ) : (
          <p role="status">
            {!data
              ? "Loading results…"
              : data.rows.length
                ? "Showing " +
                  (pages.length * 25 + 1) +
                  "–" +
                  (pages.length * 25 + data.rows.length) +
                  (data.more ? " · More available" : "")
                : search || status
                  ? "No matching games. Try another quiz or class."
                  : archived
                    ? "No archived games."
                    : "No classroom games in History. Host a quiz to see attendance and results here."}
          </p>
        )}
        {!archived && data && !data.rows.length && !status && !search && (
          <button onClick={choose}>Choose a quiz →</button>
        )}
        {controls}
      </div>
      {data?.rows.map((g) => (
        <article className="sheet stack result-card" key={g.code}>
          <div>
            <small>
              {new Date(g.created).toLocaleString()} · {g.className}
            </small>
            <h2>{g.title}</h2>
            {g.subject || "General"} · {g.questions}{" "}
            {g.questions === 1 ? "question" : "questions"} · {g.phase}
            {g.racing && " · Racing Mode"}
            {g.teamCount ? " · " + g.teamCount + " teams" : ""}
          </div>
          <ResultNumbers {...g} />
          <div className="line">
            {g.phase !== "finished" && (
              <a href={"/room/" + g.code}>Resume {g.code}</a>
            )}
            <button className="primary" onClick={() => open(g.code)}>
              Results
            </button>
            <button disabled={busy} onClick={() => archive(g)}>
              {archived ? "Restore" : "Archive"}
            </button>
            {remove(g)}
          </div>
        </article>
      ))}
      {controls}
    </section>
  );
}
