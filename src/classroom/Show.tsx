"use client";
import { useEffect, useRef, useState } from "react";
import type { State, Row } from "./model";
import { describe, graded } from "./model";
import { classAwards } from "@/lib/classAwards";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import type { SoundName } from "@/lib/sounds";
import "./show.css";

export const modes = ["quick", "show", "learn"] as const;
const titles = ["Quick Play", "Game Show", "Learning Mode"];
const labels = ["Ready", "Wave", "Dance"];
export function LobbyShow({
  s,
  busy,
  send,
}: {
  s: State;
  busy: boolean;
  send: (action: string, n: number) => void;
}) {
  const selected = modes.indexOf(s.presentation ?? "show");
  return (
    <section className="show-options" aria-label="Presentation">
      {s.host ? (
        <>
          <h3>Presentation</h3>
          <div className="show-modes">
            {titles.map((name, i) => (
              <button
                type="button"
                disabled={busy}
                aria-pressed={selected === i}
                key={name}
                onClick={() => send("presentation", i + 1)}
              >
                <strong>{name}</strong>
                <span>
                  {
                    [
                      "Straight to answers · short results",
                      "3s reading · animated reveals",
                      "5s reading · guided review",
                    ][i]
                  }
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <b>{titles[selected]} · Send a reaction</b>
          <div className="line justify-center">
            {labels.map((name, i) => (
              <button
                key={name}
                disabled={busy}
                aria-pressed={
                  s.board.find((p) => p.id === s.mine)?.signal === i + 1
                }
                onClick={() => send("signal", i + 1)}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      <p aria-live="polite">
        {s.board.filter((p) => p.signal).length} / {s.board.length} checked in
      </p>
    </section>
  );
}
export function Signal({ p }: { p: Row }) {
  return (
    <>
      <CharacterAvatar
        key={p.signal}
        {...p.look}
        size={52}
        clip={["Idle", "Cheer", "Wave", "Dance"][p.signal || 0]}
        loop={false}
      />
      {p.name}
      {!!p.signal && <small>{labels[p.signal - 1]}</small>}
    </>
  );
}
export function Intro({ s }: { s: State }) {
  const reading = !!s.preview;
  const seconds = Math.ceil(
    ((s.countdown ?? 0) -
      (reading
        ? 0
        : s.presentation === "learn"
          ? 5000
          : s.presentation === "show"
            ? 3000
            : 0)) /
      1000,
  );
  return (
    <section className="sheet show-intro center" key={String(reading)}>
      <small>
        {reading
          ? "READ FIRST · QUESTION " + (s.idx + 1)
          : s.racing
            ? "GRAND PRIX"
            : s.arena === "tug"
              ? "TUG OF WAR"
              : s.arena === "boss"
                ? "BOSS BATTLE"
                : s.teamCount
                  ? "TEAM BATTLE"
                  : "CLASSIC QUIZ"}
      </small>
      <h1>{s.preview || s.title}</h1>
      <b key={seconds}>{Math.max(1, seconds)}</b>
      <p>
        {reading
          ? "Choices open soon · Your answer timer hasn’t started"
          : "Get ready · " + s.total + " questions"}
      </p>
    </section>
  );
}
export function RoundShow({ s, next, autoReviewSeconds }: { s: State; next: () => void; autoReviewSeconds?: number }) {
  const [locked, setLocked] = useState(true);
  const ref = useRef<HTMLDialogElement>(null);
  const learn = s.presentation === "learn";
  const cb = useRef(next);
  cb.current = next;
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    const a = setTimeout(
      () => setLocked(false),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1150,
    );
    let b: ReturnType<typeof setTimeout> | undefined;
    const startRecapTimer = () => {
      clearTimeout(b);
      if (!learn) b = setTimeout(() => cb.current(), s.q.note ? 7200 : 5000);
      else if (autoReviewSeconds && !document.hidden) {
        // Explicit local demo automation respects the guided recap reading
        // interval before the separate leaderboard/results reading hold.
        b = setTimeout(() => cb.current(), 1150 + autoReviewSeconds * 1000);
      }
    };
    startRecapTimer();
    if (learn && autoReviewSeconds) document.addEventListener("visibilitychange", startRecapTimer);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      document.removeEventListener("visibilitychange", startRecapTimer);
      d.close();
    };
  }, [learn, s.q.note, autoReviewSeconds]);
  const q = s.q;
  const fastest = s.board
    .filter((p) => p.last?.correct)
    .sort((a, b) => a.last!.ms - b.last!.ms)[0];
  const streak = Math.max(0, ...s.board.map((p) => p.streak || 0));
  const voters = s.board.filter((p) => p.answered);
  return (
    <dialog
      className="show-recap"
      ref={ref}
      aria-label="Round recap"
      onCancel={(e) => {
        e.preventDefault();
        next();
      }}
    >
      <div className="stack">
        <small>
          ROUND {s.idx + 1} · {locked ? "ANSWERS LOCKED" : "ANSWER REVIEW"}
        </small>
        <h2>{q.text}</h2>
        {locked ? (
          <p role="status">Let’s see how the class did…</p>
        ) : (
          <>
            <strong>
              {voters.length} responses{" "}
              {graded(q) &&
                " · " +
                  voters.filter((p) => p.last?.correct).length +
                  " correct"}
            </strong>
            {["Matching", "Puzzle", "Pin image", "Type answer","Word search","Mystery Word","Word Scramble","Speed Hunt","Memory Match"].includes(
              q.kind,
            ) ? (
              <p>
                {q.kind === "Matching"
                  ? q.options.map((o) => o.text + " ↔ " + o.match).join(" · ")
                  : q.kind === "Pin image"
                    ? "See the marked image in results"
                    : describe(q, q.key)}
              </p>
            ) : (
              q.options.map((o, i) => {
                const n = voters.filter((p) =>
                  p.last?.value?.includes(o.id),
                ).length;
                return (
                  <div
                    className="show-bar"
                    key={o.id}
                    data-right={q.key.includes(o.id)}
                  >
                    <i
                      style={{
                        width: (100 * n) / Math.max(1, voters.length) + "%",
                      }}
                    />
                    <span>
                      {q.key.includes(o.id) ? "✓ " : ""}
                      {o.text || "Image " + (i + 1)}
                    </span>
                    <b>{n}</b>
                  </div>
                );
              })
            )}
            {q.note && <p className="show-note">{q.note}</p>}
            {fastest && (
              <p>
                Fastest correct ·{" "}
                {voters
                  .filter(
                    (p) => p.last?.correct && p.last.ms === fastest.last!.ms,
                  )
                  .map((p) => p.name)
                  .join(", ")}{" "}
                · {(fastest.last!.ms / 1000).toFixed(2)}s
              </p>
            )}
            {streak > 1 && (
              <p>
                Top streak ·{" "}
                {s.board
                  .filter((p) => p.streak === streak)
                  .map((p) => p.name)
                  .join(", ")}{" "}
                · {streak}
              </p>
            )}
          </>
        )}
        <button className="primary" autoFocus onClick={locked ? () => setLocked(false) : next}>
          {locked
            ? "Skip suspense"
            : s.arena === "tug"
              ? "Show tug results"
              : "Show leaderboard"}{" "}
          →
        </button>
      </div>
    </dialog>
  );
}
export function Awards({
  s,
  play,
}: {
  s: State;
  play: (sound: SoundName) => void;
}) {
  const rounds = s.gradedRounds ?? [];
  const awards = classAwards(s.board, rounds);
  const [page, change] = useState(0);
  const award = awards[page];
  const totals = rounds.map((i) => ({
    i,
    hits: s.board.filter((p) => p.rounds?.[i]?.[0]).length,
  }));
  const review = totals
    .filter((t) => t.hits < s.board.length)
    .sort((a, b) => a.hits - b.hits)
    .slice(0, 3);
  useEffect(() => {
    if (award && s.presentation !== "quick") play("place");
  }, [page, award?.title, play, s.presentation]);
  if (!rounds.length || !s.board.length) return null;
  return (
    <section
      aria-label="Special awards"
      className="sheet stack center show-awards"
    >
      {award && (
        <>
          <small>
            SPECIAL AWARDS · {page + 1} / {awards.length}
          </small>
          <div key={page} aria-live="polite" className="award-feature">
            <CharacterAvatar
              {...award.winners[0].look}
              size={146}
              clip={["Cheer", "Win", "Dance"][page % 3]}
              loop={false}
            />
            <div>
              <h2>{award.title}</h2>
              <strong>{award.winners.map((p) => p.name).join(" · ")}</strong>
              <p>{award.detail}</p>
            </div>
          </div>
          <div className="line justify-center">
            {awards.map((a, i) => (
              <button
                key={a.title}
                aria-pressed={i === page}
                onClick={() => change(i)}
              >
                {a.title}
              </button>
            ))}
          </div>
        </>
      )}
      <h3>Learning summary</h3>
      <p>
        {Math.round(
          (100 * totals.reduce((sum, t) => sum + t.hits, 0)) /
            (rounds.length * s.board.length),
        )}
        % class accuracy · {rounds.length} graded questions
      </p>
      {review.length > 0 && (
        <p>
          Review together ·{" "}
          {review
            .map(
              (t) =>
                "Q" +
                (t.i + 1) +
                " (" +
                t.hits +
                "/" +
                s.board.length +
                " correct)",
            )
            .join(" · ")}
        </p>
      )}
    </section>
  );
}
