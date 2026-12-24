"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { endGameAction } from "@/app/games/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

type Player = { id: string; nickname: string; joined_at: string; score: number };

export function HostLobby({
  gameId,
  joinCode,
  status: initialStatus,
  quizTitle,
  initialPlayers,
}: {
  gameId: string;
  joinCode: string;
  status: string;
  quizTitle: string;
  initialPlayers: Player[];
}) {
  const router = useRouter();
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [status, setStatus] = useState(initialStatus);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`host-game:${gameId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `game_id=eq.${gameId}` },
        async () => {
          const { data } = await supabase
            .from("players")
            .select("id, nickname, joined_at, score")
            .eq("game_id", gameId)
            .order("joined_at", { ascending: true });
          if (data) setPlayers(data as Player[]);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        (payload) => {
          const next = (payload.new as { status?: string })?.status;
          if (next) setStatus(next);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId]);

  async function handleEnd() {
    if (ending) return;
    if (!window.confirm("End this game? Players will no longer be able to join.")) return;
    setEnding(true);
    setError(null);
    const res = await endGameAction(gameId);
    if (!res.ok) {
      setError(res.error ?? "Could not end the game.");
      setEnding(false);
      return;
    }
    router.refresh();
  }

  const finished = status === "finished";

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="mt-6 rounded-[2rem] border border-white/10 bg-stage-800/70 p-6 text-center shadow-2xl shadow-black/40 sm:p-10">
        <p className="font-display text-sm font-semibold tracking-[0.2em] text-sun-400 uppercase">Join code</p>
        <p className="mt-2 font-display text-6xl font-bold tracking-[0.25em] text-white sm:text-7xl">{joinCode}</p>
        <p className="mt-3 text-white/65">Players enter this code on their phone to join.</p>
        <p className="mt-1 text-sm text-white/50">{quizTitle}</p>
      </div>

      <section className="mt-6 rounded-3xl border border-white/10 bg-stage-800/70 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-white">
            Players <span className="text-white/50">({players.length})</span>
          </h2>
          {finished ? (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/70">Finished</span>
          ) : (
            <span className="rounded-full bg-answer-green/20 px-3 py-1 text-xs font-bold text-[#7ef0b0]">Lobby open</span>
          )}
        </div>

        {players.length === 0 ? (
          <div className="mt-6 rounded-2xl border-2 border-dashed border-white/15 bg-stage-900/40 px-6 py-10 text-center">
            <p className="font-display text-lg font-semibold text-white">Waiting for players…</p>
            <p className="mt-1 text-sm text-white/60">Share the join code. The list updates live.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {players.map((p, i) => (
              <li
                key={p.id}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-sun-400 font-display text-sm font-bold text-stage-900">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                  {p.nickname}
                </span>
              </li>
            ))}
          </ul>
        )}

        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-answer-red/25 px-4 py-3 text-sm font-bold text-white">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled
            title="Gameplay comes in the next step"
            className="cursor-not-allowed rounded-2xl bg-white/10 px-6 py-3 font-display text-base font-bold text-white/40"
          >
            Start game (next step)
          </button>
          {!finished ? (
            <button
              type="button"
              onClick={handleEnd}
              disabled={ending}
              className="rounded-2xl border-2 border-answer-red/50 px-5 py-3 font-display text-base font-bold text-[#ffb3bf] transition hover:bg-answer-red/15 disabled:cursor-wait disabled:opacity-50"
            >
              {ending ? "Ending…" : "End game"}
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}