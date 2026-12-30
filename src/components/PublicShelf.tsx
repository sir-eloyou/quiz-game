"use client";
import {PublicQuizRewardCard,usePublicRewardEligibility} from "./PublicQuizRewardCard";
import {useStudyGuideAvailability} from "@/lib/useStudyGuideAvailability";
import { PublicQuizEmpty } from "./PublicQuizEmpty";
import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { useLiveCounts } from "@/classroom/liveActivity";

type Quiz = { title: string; code: string; count: number; access: string };
const covers = [
  "M24 13Q14 6 3 10V38Q14 34 24 41Q34 34 45 38V10Q34 6 24 13V41",
  "M17 4H31M20 4V19L6 39Q4 44 10 44H38Q44 44 42 39L28 19V4M14 29H34M22 35h1M27 39h1",
  "M41 24A17 17 0 1 1 7 24A17 17 0 1 1 41 24M8 23C-10 41 13 38 29 29S54 8 39 14",
  "M24 4L30 17L45 19L34 30L37 44L24 37L11 44L14 30L3 19L18 17Z",
];
function cover(title: string) {
  if (/scripture|bible|follow me|prophet/i.test(title)) return 0;
  if (/science|matter|chem/i.test(title)) return 1;
  if (/planet|solar|space|mars/i.test(title)) return 2;
  return 3;
}
export function PublicShelf({signedIn,account}:{signedIn:boolean;account?:string}) {
  const [items, list] = useState<Quiz[] | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const { data, error } = await createBrowserSupabaseClient()
          .rpc("quest_access", { op: "library", args: {} })
          .abortSignal(controller.signal);
        if (error || !Array.isArray(data)) throw Error();
        if (!controller.signal.aborted)
          list(data.filter((q: Quiz) => q.access === "public"));
      } catch {
        if (!controller.signal.aborted) list(null);
      }
    }
    void read();
    return () => controller.abort();
  }, [attempt]);
  const visible = items?.slice(0, 3) ?? [];
  const { counts, status } = useLiveCounts(visible.map(q => q.code));
  const studyGuides=useStudyGuideAvailability(visible);
  const reward=usePublicRewardEligibility(visible.map(q=>q.code),signedIn,account);
  return (
    <section className="public-shelf" aria-labelledby="public-title">
      <div className="shelf-heading">
        <h2 id="public-title">Public quiz library</h2>
        <a href="/library">View all {items?.length || ""} →</a>
      </div>
      {items?.length ? (
        <div className="quiz-shelf">
          {visible.map((q) => {
            const art = cover(q.title);
            const activity = counts[q.code];
            const waiting = activity?.waiting ?? 0;
            const joinable = waiting > 0 && activity?.joinMode != null && activity?.joinGroup != null;
            const matchHref = "/match?quiz=" + encodeURIComponent(q.code) + (joinable ? "&mode=" + activity.joinMode + "&group=" + (activity.joinGroup ? "1" : "0") : "");
            return (
              <article key={q.code} className="pq-shelf-card">
                <div className={"shelf-art art-" + art} aria-hidden>
                  <svg
                    viewBox="0 0 48 48"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  >
                    <path d={covers[art]} />
                  </svg>
                </div>
                <div className="shelf-copy">
                  <h3>{q.title}</h3>
                  <p>
                    {q.count} {q.count === 1 ? "question" : "questions"}
                  </p>
                  <div className="shelf-live" aria-label="Recent public match activity">
                    {activity ? <>
                      <span className={waiting ? "shelf-badge waiting" : "shelf-badge muted"}>{waiting ? waiting + " waiting" : "No one waiting"}</span>
                      {joinable && <span className="shelf-badge ready">Ready to join</span>}
                    </> : <span className="shelf-badge muted">{status === "loading" ? "Checking activity…" : "Activity unavailable"}</span>}
                  </div>
                  <PublicQuizRewardCard value={reward.data[q.code]} status={reward.status} loginNext="/"/>
                  <div className="shelf-actions pq-card-actions">
                    {studyGuides.has(q.code)&&<a href={"/study/"+q.code} aria-label={"Study guide · "+q.title}>Study guide</a>}
                    <a
                      href={matchHref}
                      className={joinable ? "shelf-join" : undefined}
                      aria-label={(joinable ? "Join match" : "Find match") + " · " + q.title}
                    >
                      {joinable ? "Join match" : "Find match"}
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : items?.length === 0 ? (
        <PublicQuizEmpty signedIn={signedIn}/>
      ) : (
        <p role="status">
          {items === undefined ? (
            "Loading quizzes…"
          ) : items === null ? (
            <>
              Couldn’t load quizzes.{" "}
              <button
                onClick={() => {
                  list(undefined);
                  retry(attempt + 1);
                }}
              >
                Try again
              </button>
            </>
          ) : null}
        </p>
      )}
    </section>
  );
}
