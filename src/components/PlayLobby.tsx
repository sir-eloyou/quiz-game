"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

type StoredPlayer = { playerId: string; gameId: string; nickname: string; quizTitle?: string };
type Player = { id: string; nickname: string };

export function PlayLobby({ code }: { code: string }) {
  const [stored, setStored] = useState<StoredPlayer | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [status, setStatus] = useState<string>("lobby");
  const [quizTitle, setQuizTitle] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let parsed: StoredPlayer | null = null;
    try {
      const raw = localStorage.getItem(`quiz-player:${code}`);
      if (raw) parsed = JSON.parse(raw) as StoredPlayer;
    } catch {
      parsed = null;
    }
    setStored(parsed);
    setLoaded(true);
  }, [code]);

  useEffect(() => {
    if (!stored) return;
    const supabase = createBrowserSupabaseClient();
    let cancelled = false;

    async function load() {
      const { data: game } = await supabase
        .from("games")
        .select("id, status, quiz_id, quizzes(title)")
        .eq("join_code", code)
        .maybeSingle();
      if (cancelled) return;
      if (game) {
        const g = game as unknown as { status: string; quizzes: { title: string } | null };
        setStatus(g.status);
        if (g.quizzes?.title) setQuizTitle(g.quizzes.title);
      }
      const { data: ps } = await supabase
        .from("players")
        .select("id, nickname")
        .eq("game_id", stored!.gameId)
        .order("joined_at", { ascending: true });
      if (cancelled) return;
      if (ps) setPlayers(ps as Player[]);
    }

    load();

    const channel = supabase
      .channel(`play-game:${code}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `game_id=eq.${stored.gameId}` },
        async () => {
          const { data } = await supabase
            .from("players")
            .select("id, nickname")
            .eq("game_id", stored!.gameId)
            .order("joined_at", { ascending: true });
          if (data) setPlayers(data as Player[]);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${stored.gameId}` },
        (payload) => {
          const next = (payload.new as { status?: string })?.status;
          if (next) setStatus(next);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [stored, code]);

  if (!loaded) {
    return (
      <main className="mx-auto w-full max-w-md px-4 pt-10 pb-20 text-center">
        <p className="text-white/60">Loading…</p>
      </main>
    );
  }

  if (!stored) {
    return (
      <main className="mx-auto w-full max-w-md px-4 pt-10 pb-20 text-center">
        <div className="rounded-3xl border border-white/10 bg-stage-800/70 p-8">
          <p className="font-display text-xl font-semibold text-white">You have not joined this game yet</p>
          <p className="mt-2 text-white/65">Enter the code and a nickname to join.</p>
          <Link
            href="/join"
            className="mt-6 inline-block rounded-2xl bg-sun-400 px-5 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none"
          >
            Join a game
          </Link>
        </div>
      </main>
    );
  }

  const title = quizTitle || stored.quizTitle || "Quiz";

  return (
    <main className="mx-auto w-full max-w-md px-4 pt-8 pb-20 sm:px-6">
      <div className="animate-pop rounded-3xl border border-white/10 bg-stage-800/70 p-6 text-center shadow-2xl shadow-black/40">
        <p className="font-display text-sm font-semibold tracking-[0.2em] text-sun-400 uppercase">You joined</p>
        <p className="mt-2 font-display text-2xl font-bold text-white">{stored.nickname}</p>
        <p className="mt-1 text-white/65">{title}</p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold text-white">
          Code <span className="tracking-[0.2em]">{code}</span>
        </div>
      </div>

      <section className="mt-6 rounded-3xl border border-white/10 bg-stage-800/70 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-white">
            Players <span className="text-white/50">({players.length})</span>
          </h2>
          {status === "finished" ? (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/70">Finished</span>
          ) : status === "playing" ? (
            <span className="rounded-full bg-sun-400/20 px-3 py-1 text-xs font-bold text-sun-400">In progress</span>
          ) : (
            <span className="rounded-full bg-answer-green/20 px-3 py-1 text-xs font-bold text-[#7ef0b0]">Waiting</span>
          )}
        </div>

        {status === "lobby" ? (
          <p className="mt-3 text-sm text-white/60">Waiting for the host to start the game…</p>
        ) : status === "playing" ? (
          <p className="mt-3 text-sm text-sun-400">Game in progress. Gameplay comes in the next step.</p>
        ) : (
          <p className="mt-3 text-sm text-white/60">The game has ended.</p>
        )}

        <ul className="mt-4 grid gap-2">
          {players.map((p) => (
            <li
              key={p.id}
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                p.id === stored.playerId
                  ? "border-sun-400/60 bg-sun-400/10"
                  : "border-white/10 bg-white/5"
              }`}
            >
              <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                {p.nickname}
                {p.id === stored.playerId ? (
                  <span className="ml-2 text-xs font-bold text-sun-400">(you)</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-answer-red/25 px-4 py-3 text-sm font-bold text-white">
          {error}
        </p>
      ) : null}
    </main>
  );
}