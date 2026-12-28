"use client";
import { useEffect, useState } from "react";
import { db } from "@/classroom/model";
import { HeroModel } from "@/components/CharacterPicker";
import { CHARACTERS } from "@/lib/characters";
import "./tv.css";
type Feed = {
  title: string;
  mode: string;
  phase: string;
  round: number;
  total: number;
  left: number;
  players: { name: string; hero: string; score: number }[];
};
const closed = "This TV link is unavailable. Ask a player for a new link.";
export default function Watch() {
  const [feed, set] = useState<Feed>(),
    [notice, say] = useState("Connecting to the match…"),
    [full, toggle] = useState(false),
    [canFull, allow] = useState(false);
  useEffect(() => {
    let timer = 0,
      request: AbortController | undefined,
      active = true;
    const screen = () => toggle(!!document.fullscreenElement);
    allow(!!document.fullscreenEnabled);
    async function poll() {
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) return;
      const ticket = location.hash.slice(1);
      if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket)) {
        set(undefined);
        say(closed);
        return;
      }
      const current = (request = new AbortController());
      let delay = 3000;
      try {
        const { data, error } = await db()
          .rpc("quest_watch", { ticket_id: ticket })
          .abortSignal(
            AbortSignal.any([current.signal, AbortSignal.timeout(8000)]),
          );
        if (!active || current.signal.aborted) return;
        if (error) throw Error();
        set(data || undefined);
        say(data ? "" : closed);
        if (!data) return;
        delay =
          data.phase === "finished"
            ? 5000
            : Math.max(450, Math.min(1000, data.left + 70));
        if (!data.left && data.phase !== "finished") delay = 1800;
      } catch {
        if (!active || current.signal.aborted) return;
        say("Connection interrupted · Reconnecting…");
      }
      timer = window.setTimeout(poll, delay);
    }
    function change() {
      set(undefined);
      say("Connecting to the match…");
      void poll();
    }
    window.addEventListener("hashchange", change);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    document.addEventListener("fullscreenchange", screen);
    void poll();
    return () => {
      active = false;
      request?.abort();
      clearTimeout(timer);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
      document.removeEventListener("fullscreenchange", screen);
    };
  }, []);
  const final = feed?.phase === "finished",
    players = [...(feed?.players || [])].sort((a, b) => b.score - a.score);
  const tied = players.length === 2 && players[0].score === players[1].score;
  const label =
    feed &&
    (
      {
        waiting: "Finding an opponent",
        ready: "Players getting ready",
        countdown: "Starting in",
        open: "Time left",
        reveal: "Scores updated",
        finished: "Final podium",
      } as Record<string, string>
    )[feed.phase];
  return (
    <main className="quest-tv">
      <header>
        <b>✦ COVENANT QUEST</b>
        <span>● {notice ? "TV" : final ? "FINAL" : "LIVE"} · SPECTATOR</span>
        {canFull && (
          <button
            onClick={async () => {
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
              } catch {
                allow(false);
              }
            }}
          >
            {full ? "Exit fullscreen" : "Fullscreen"}
          </button>
        )}
      </header>
      {notice && <p role="status">{notice}</p>}
      {!feed && notice === closed && <a href="/">Back home</a>}
      {feed && (
        <section>
          <div className="tv-kicker">
            {feed.mode} · Round {feed.round} / {feed.total}
          </div>
          <h1>{feed.title}</h1>
          <div className="tv-meter">
            <i style={{ width: (100 * feed.round) / feed.total + "%" }} />
          </div>
          <h2 aria-live="polite">
            {final
              ? tied
                ? "It’s a tie!"
                : players[0].name + " wins!"
              : label}
          </h2>
          <div className="tv-clock">
            {final
              ? label
              : notice
                ? "—"
                : feed.left
                  ? Math.ceil(feed.left / 1000) + "s"
                  : "Waiting for player update…"}
          </div>
          <div className={"tv-board" + (final ? " tv-final" : "")}>
            {players.map((p, i) => {
              const hero =
                CHARACTERS.find((c) => c.id === p.hero) ?? CHARACTERS[0];
              return (
                <article
                  key={p.name}
                  className={i === 0 || tied ? "tv-top" : ""}
                >
                  <strong>
                    {players.length === 1
                      ? "PLAYER"
                      : tied
                        ? "TIED"
                        : i === 0
                          ? final
                            ? "★ FIRST"
                            : "#1"
                          : "#2"}
                  </strong>
                  <div className="tv-avatar">
                    <HeroModel
                      value={{
                        characterId: hero.id,
                        color: hero.defaultColor,
                        item: "none",
                      }}
                    />
                  </div>
                  <h3>{p.name}</h3>
                  <div className="tv-points">
                    {p.score.toLocaleString()} <small>pts</small>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
