"use client";
import { useEffect, useRef, useState } from "react";
import { SoundToggle } from "@/components/SoundToggle";
import { useQuizSounds } from "@/lib/sounds";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { HeroModel } from "@/components/CharacterPicker";
import { describe, rpc, graded, type State, type Row } from "./model";
import { Response, Picture } from "./Question";
function Count({ from, to }: { from: number; to: number }) {
  const [n, set] = useState(from);
  useEffect(() => {
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    function step(now: number) {
      const f = Math.min(1, (now - start) / 950);
      set(Math.round(from + (to - from) * (1 - (1 - f) ** 3)));
      if (f < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return <>{n.toLocaleString()}</>;
}
function rank(board: Row[], key: "score" | "previous") {
  return [...board].sort((a, b) => b[key] - a[key]);
}
function Standings({ s }: { s: State }) {
  const [limit, set] = useState(5);
  const [shifted, shift] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => shift(true), 180);
    return () => clearTimeout(t);
  }, []);
  const list = rank(s.board, "score"),
    old = rank(s.board, "previous");
  const gain = (p: Row) => old.indexOf(p) - list.indexOf(p);
  const mover = list.slice().sort((a, b) => gain(b) - gain(a))[0];
  const peak = Math.max(1, list[0]?.score || 1);
  const winner = s.phase === "finished";
  return (
    <section className="sheet stack">
      <div className="line">
        <h2>{winner ? "Final standings" : "Leaderboard"}</h2>
        {[5, 10, 9999].map((n) => (
          <button key={n} aria-pressed={limit === n} onClick={() => set(n)}>
            {n === 9999 ? "Everyone" : "Top " + n}
          </button>
        ))}
      </div>
      {mover && gain(mover) > 0 && (
        <b className="gold">
          ↗ {mover.name} climbed {gain(mover)} places!
        </b>
      )}
      <div
        style={{
          position: "relative",
          height: Math.min(list.length, limit) * 78,
        }}
      >
        {list.slice(0, limit).map((p, i) => (
          <div
            key={p.id}
            className={"race " + (p.id === s.mine ? "own" : "")}
            style={{
              transform:
                "translateY(" +
                78 * (shifted ? i : Math.min(old.indexOf(p), limit - 1)) +
                "px)",
            }}
          >
            <div
              className="meter"
              style={{
                width: (100 * (shifted ? p.score : p.previous)) / peak + "%",
              }}
            />
            <strong>{i === 0 ? "♛" : i + 1}</strong>
            <CharacterAvatar
              {...p.look}
              size={42}
              clip={
                winner && !i
                  ? "Win"
                  : gain(p) > 0
                    ? "Top move"
                    : p.last?.correct
                      ? "Cheer"
                      : "Idle"
              }
            />
            <div className="grow truncate">
              {p.name}
              <small>
                {gain(p) > 0 ? "↑ " + gain(p) + " " : ""}
                {p.streak >= 3 ? "🔥 " + p.streak : ""}
              </small>
            </div>
            <div>
              <Count from={p.previous || 0} to={p.score} />
              {!!p.last?.points && (
                <small className="gold">+{p.last.points}</small>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
export default function Room({
  code,
  student,
}: {
  code: string;
  student: boolean;
}) {
  const [left, remaining] = useState(0);
  const [s, set] = useState<State>(),
    [error, warn] = useState(""),
    [pending, busy] = useState(false),
    [online, connected] = useState(true);
  const { enabled, toggle, play } = useQuizSounds();
  const heard = useRef("");
  useEffect(() => {
    if (!s) return;
    const cue = s.idx + "-" + s.phase;
    if (heard.current === cue) return;
    const initial = !heard.current;
    heard.current = cue;
    if (initial) return;
    if (s.phase === "finished") void play("finish");
    if (s.phase === "open") void play("start");
    if (s.phase === "reveal") {
      const before = rank(s.board, "previous"),
        now = rank(s.board, "score");
      const rose = now.some(
        (p, i) => (s.host || p.id === s.mine) && i < before.indexOf(p),
      );
      const mine = now.find((p) => p.id === s.mine);
      void play(
        rose ? "rise" : mine?.last?.correct === false ? "wrong" : "reveal",
      );
    }
  }, [s, play]);
  useEffect(() => {
    if (s?.phase !== "open") return;
    const end = performance.now() + s.left;
    const update = () => remaining(Math.max(0, end - performance.now()));
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [s]);
  const tick = useRef("");
  useEffect(() => {
    if (s?.phase !== "open" || left <= 0 || left > 5000) return;
    const k = s.idx + "-" + Math.ceil(left / 1000);
    if (tick.current !== k) {
      tick.current = k;
      void play("tick");
    }
  }, [s, left, play]);
  const refresh = useRef(() => {}),
    key = "pending:" + code;
  function args() {
    return {
      code,
      token: student ? sessionStorage.getItem("seat:" + code) : null,
    };
  }
  useEffect(() => {
    let stop = false,
      timer: ReturnType<typeof setTimeout>,
      running = false;
    async function poll() {
      if (stop || running) return;
      running = true;
      clearTimeout(timer);
      try {
        if (student && !args().token)
          throw Error("Please rejoin with your PIN.");
        const state = await rpc<State>("state", args());
        if (stop) return;
        set(state);
        connected(true);
        warn("");
        const saved = sessionStorage.getItem(key);
        if (student && saved) {
          const data = JSON.parse(saved);
          if (
            state.phase !== "open" ||
            state.left <= 0 ||
            state.idx !== data.idx ||
            state.board.find((p) => p.id === state.mine)?.answered
          )
            sessionStorage.removeItem(key);
          else {
            await rpc("answer", { ...args(), ...data });
            sessionStorage.removeItem(key);
            warn("");
          }
        }
      } catch (e) {
        connected(false);
        warn((e as Error).message);
      } finally {
        running = false;
        if (!stop) timer = setTimeout(poll, 1700);
      }
    }
    refresh.current = poll;
    void poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [code, student]);
  async function act(answer?: string[]) {
    if (!s || pending) return;
    busy(true);
    warn("");
    const data = { idx: s.idx, phase: s.phase, answer };
    try {
      if (answer) sessionStorage.setItem(key, JSON.stringify(data));
      await rpc(answer ? "answer" : "advance", { ...args(), ...data });
      sessionStorage.removeItem(key);
      refresh.current();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      busy(false);
    }
  }
  if (!s)
    return (
      <main className="desk">
        <p>{error || "Connecting…"}</p>
        <a href="/join">Rejoin</a>
      </main>
    );
  const list = rank(s.board, "score"),
    mine = list.find((p) => s.mine === p.id),
    q = s.q,
    done = s.phase === "finished",
    open = s.phase === "open",
    lobby = s.phase === "lobby";
  const index = mine ? list.indexOf(mine) : 0;
  const up = mine ? rank(s.board, "previous").indexOf(mine) - index : 0;
  const voted = list.filter((p) => p.answered).length;
  const counts = new Map<string, number>();
  for (const p of list)
    for (const v of p.last?.value || [])
      counts.set(v, (counts.get(v) || 0) + 1);
  return (
    <main className="desk stack">
      <div className="line">
        <a href={s.host ? "/classroom" : "/"}>
          ← {s.host ? "Teacher desk" : "Home"}
        </a>
        <b>{s.title}</b>
        <span className="gold">Room {code}</span>
        <SoundToggle
          enabled={enabled}
          onToggle={toggle}
          quiet={open}
          finished={done}
        />
      </div>
      {!online && <p>Reconnecting…</p>}
      {error && <p role="alert">{error}</p>}
      {s.host && !done && (
        <button
          className="primary"
          disabled={pending || !list.length}
          onClick={() => act()}
        >
          {lobby
            ? "Start game"
            : open
              ? "Reveal answers"
              : s.idx === s.total - 1
                ? "Show podium"
                : "Next question"}{" "}
          →
        </button>
      )}
      {lobby ? (
        <section className="sheet stack center">
          <h2>Join at {location.host}/join</h2>
          <h1>{code}</h1>
          <p>
            {list.length} ready · {s.total} questions
          </p>
          {mine && (
            <div className="picker-stage">
              <HeroModel value={mine.look} />
            </div>
          )}
          <div className="line">
            {list.map((p) => (
              <div key={p.id}>
                <CharacterAvatar {...p.look} size={52} />
                {p.name}
              </div>
            ))}
          </div>
        </section>
      ) : done ? (
        <section className="sheet center stack">
          <div className="confetti" aria-hidden>
            {Array.from({ length: 42 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 41) % 100) + "%",
                  animationDelay: (i % 8) * 0.22 + "s",
                  background: ["#63fada", "#facb47", "#fc6bb7", "#a498ff"][
                    i % 4
                  ],
                }}
              />
            ))}
          </div>
          <h1>Class champions</h1>
          <div className="podium">
            {[1, 0, 2].map(
              (i) =>
                list[i] && (
                  <div key={i} style={{ animationDelay: (2 - i) * 0.8 + "s" }}>
                    <CharacterAvatar
                      {...list[i].look}
                      size={i ? 86 : 108}
                      clip={i ? "Cheer" : "Win"}
                    />
                    <b>{list[i].name}</b>
                    <div style={{ height: 130 - i * 32 }}>
                      #{i + 1}
                      <br />
                      {list[i].score}
                    </div>
                  </div>
                ),
            )}
          </div>
          {mine && (
            <h2>
              You finished #{index + 1} · {mine.score} points
            </h2>
          )}
          {s.host && (
            <a href={"/classroom?report=" + code}>View results & awards →</a>
          )}
        </section>
      ) : (
        <section className="sheet stack">
          <div className="line">
            <b>
              {s.idx + 1} / {s.total} · {q.kind}
            </b>
            <span>
              {voted} / {list.length} answered
            </span>
            {open && <b className="gold">{Math.ceil(left / 1000)}s</b>}
          </div>
          {open && <progress max={q.seconds * 1000} value={left} />}
          {open && mine && !mine.answered && left > 0 ? (
            <Response key={s.idx} q={q} send={act} locked={pending} />
          ) : (
            <>
              <h2>{q.text}</h2>
              {q.image && (
                <Picture
                  src={q.image}
                  point={!open && q.kind === "Pin image" ? q.key : undefined}
                />
              )}
              {open && mine ? (
                <p>
                  {mine.answered ? "✓ Answer saved" : "Time’s up"} · Waiting for
                  the host
                </p>
              ) : (
                <>
                  <div className="choices">
                    {q.options.map((o, i) => (
                      <div className="answer" key={o.id}>
                        {o.image && (
                          <img src={o.image} alt={"Choice " + (i + 1)} />
                        )}
                        {o.text}{" "}
                        {!open &&
                          (q.kind === "Matching"
                            ? " ↔ " + o.match
                            : q.kind === "Puzzle"
                              ? " · #" + (q.key.indexOf(o.id) + 1)
                              : q.key.includes(o.id)
                                ? "✓"
                                : "")}
                        {!open &&
                          s.host &&
                          !["Matching", "Puzzle"].includes(q.kind) && (
                            <small>{counts.get(o.id) || 0} votes</small>
                          )}
                      </div>
                    ))}
                  </div>
                  {!open && (
                    <>
                      {q.kind === "Type answer" && (
                        <b>Accepted · {q.key.join(" / ")}</b>
                      )}
                      <p>{q.note}</p>
                      {s.host && q.kind === "Word cloud" && (
                        <div className="line">
                          {[...counts].map(([v, n]) => (
                            <b
                              key={v}
                              style={{ fontSize: Math.min(46, 16 + n * 4) }}
                            >
                              {v} ×{n}
                            </b>
                          ))}
                        </div>
                      )}
                      {mine && (
                        <div className="center">
                          <CharacterAvatar
                            {...mine.look}
                            size={108}
                            clip={
                              up > 0
                                ? "Top move"
                                : mine.last?.correct
                                  ? "Cheer"
                                  : "Idle"
                            }
                            loop={false}
                          />
                          <h2>
                            {!mine.last
                              ? "No answer"
                              : !graded(q)
                                ? "Response saved"
                                : mine.last.correct
                                  ? "Correct! +" + mine.last.points
                                  : "Try again next round"}
                          </h2>
                          <p>
                            {describe(q, mine.last?.value)} · #{index + 1}{" "}
                            {up > 0 && "↑ " + up} · {mine.score} points ·{" "}
                            {mine.streak} streak
                          </p>
                          {index > 0 && (
                            <p>
                              {list[index - 1].score - mine.score} points behind{" "}
                              {list[index - 1].name}
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
      {!lobby && !open && <Standings s={s} />}
    </main>
  );
}
