"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { endGameAction } from "@/app/games/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { answerStyle } from "@/lib/answer";
import { AnswerShape } from "@/components/AnswerShape";
import { useQuizSounds, unlockAudio } from "@/lib/sounds";
import { SoundToggle } from "@/components/SoundToggle";
import { CharacterAvatar } from "@/components/CharacterAvatar";

type Player = {
  id: string;
  nickname: string;
  joined_at: string;
  score: number;
  character_id?: string;
  character_color?: string;
  character_item?: string;
};
type QuestionOption = { id: string; text: string; is_correct: boolean; position: number };
type Question = { id: string; text: string; time_limit: number; position: number; options: QuestionOption[] | null };
type BrowserClient = ReturnType<typeof createBrowserSupabaseClient>;

export function HostLobby({
  gameId,
  joinCode,
  status: initialStatus,
  quizTitle,
  currentQuestionIndex: initialIndex,
  questionStartedAt: initialStartedAt,
  initialPlayers,
  questions,
}: {
  gameId: string;
  joinCode: string;
  status: string;
  quizTitle: string;
  currentQuestionIndex: number;
  questionStartedAt: string | null;
  initialPlayers: Player[];
  questions: Question[];
}) {
  const router = useRouter();
  const { enabled: soundOn, toggle: toggleSound, play } = useQuizSounds();
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [status, setStatus] = useState(initialStatus);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [startedAt, setStartedAt] = useState<string | null>(initialStartedAt);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [ending, setEnding] = useState(false);
  const [starting, setStarting] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [channelDown, setChannelDown] = useState(false);
  const [now, setNow] = useState(Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const revealSoundRef = useRef<string | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const finishSoundRef = useRef(false);

  const totalQuestions = questions.length;
  const currentQuestion = questions[currentIndex] ?? null;

  function remainingSeconds(): number {
    if (!startedAt || !currentQuestion) return currentQuestion?.time_limit ?? 0;
    const start = new Date(startedAt).getTime();
    const elapsed = Math.floor((now - start) / 1000);
    const limit = currentQuestion.time_limit ?? 0;
    return Math.min(limit, Math.max(0, limit - elapsed));
  }

  const refreshState = useCallback(
    async (supabase: BrowserClient) => {
      const { data: game } = await supabase
        .from("games")
        .select("status, current_question_index, question_started_at")
        .eq("id", gameId)
        .maybeSingle();
      const g = game as { status: string; current_question_index: number; question_started_at: string | null } | null;
      if (g) {
        setStatus(g.status);
        setCurrentIndex(g.current_question_index);
        setStartedAt(g.question_started_at);
      }
      const { data: ps } = await supabase
        .from("players")
        .select("id, nickname, joined_at, score, character_id, character_color, character_item")
        .eq("game_id", gameId)
        .order("joined_at", { ascending: true });
      if (ps) setPlayers(ps as Player[]);
      const idx = g?.current_question_index ?? null;
      const qid = idx != null ? questions[idx]?.id : null;
      if (g?.status === "playing" && qid) {
        const { count } = await supabase
          .from("answers")
          .select("id", { count: "exact", head: true })
          .eq("game_id", gameId)
          .eq("question_id", qid);
        setAnsweredCount(count ?? 0);
      }
    },
    [gameId, questions],
  );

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
            .select("id, nickname, joined_at, score, character_id, character_color, character_item")
            .eq("game_id", gameId)
            .order("joined_at", { ascending: true });
          if (data) setPlayers(data as Player[]);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        (payload) => {
          const n = payload.new as { status?: string; current_question_index?: number; question_started_at?: string | null };
          if (n.status) setStatus(n.status);
          if (typeof n.current_question_index === "number") setCurrentIndex(n.current_question_index);
          if (n.question_started_at !== undefined) setStartedAt(n.question_started_at);
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "answers", filter: `game_id=eq.${gameId}` },
        async (payload) => {
          const row = payload.new as { question_id?: string };
          const qid = row.question_id ?? currentQuestion?.id;
          if (!qid) return;
          const { count } = await supabase
            .from("answers")
            .select("id", { count: "exact", head: true })
            .eq("game_id", gameId)
            .eq("question_id", qid);
          setAnsweredCount(count ?? 0);
        },
      )
      .subscribe((channelStatus) => {
        if (channelStatus === "SUBSCRIBED") {
          setChannelDown(false);
          void refreshState(supabase);
        } else if (channelStatus === "CHANNEL_ERROR" || channelStatus === "TIMED_OUT") {
          setChannelDown(true);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, currentQuestion?.id, refreshState]);

  // Refresh after a reconnect, when the tab becomes visible, and as a safety net.
  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const refresh = () => {
      void refreshState(supabase);
    };
    const onOnline = () => {
      setOffline(false);
      refresh();
    };
    const onOffline = () => setOffline(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        refresh();
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    if (typeof navigator !== "undefined") setOffline(!navigator.onLine);
    const poll = setInterval(() => {
      if (navigator.onLine) refresh();
    }, 4000);
    return () => {
      clearInterval(poll);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshState]);

  // Refresh answered count when question changes.
  useEffect(() => {
    if (status !== "playing" || !currentQuestion) {
      setAnsweredCount(0);
      return;
    }
    const supabase = createBrowserSupabaseClient();
    supabase
      .from("answers")
      .select("id", { count: "exact", head: true })
      .eq("game_id", gameId)
      .eq("question_id", currentQuestion.id)
      .then(({ count }) => setAnsweredCount(count ?? 0));
  }, [gameId, status, currentQuestion]);

  // Timer tick.
  useEffect(() => {
    timerRef.current = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Reset per-question sound markers.
  useEffect(() => {
    revealSoundRef.current = null;
    lastTickRef.current = null;
  }, [currentQuestion?.id]);

  const finished = status === "finished";
  const playing = status === "playing";
  const remaining = remainingSeconds();
  const expired = playing && remaining <= 0;
  const timeLimit = currentQuestion?.time_limit ?? 0;
  const progress = timeLimit > 0 ? Math.min(100, Math.max(0, (remaining / timeLimit) * 100)) : 0;

  // Tick and reveal sounds.
  useEffect(() => {
    if (!playing || !currentQuestion) return;
    if (expired) {
      if (revealSoundRef.current !== currentQuestion.id) {
        revealSoundRef.current = currentQuestion.id;
        play("reveal");
      }
      return;
    }
    if (remaining > 0 && remaining <= 5 && lastTickRef.current !== remaining) {
      lastTickRef.current = remaining;
      play("tick");
    }
  }, [playing, expired, remaining, currentQuestion, play]);

  // Finish sound.
  useEffect(() => {
    if (finished && !finishSoundRef.current) {
      finishSoundRef.current = true;
      play("finish");
    }
    if (status === "lobby") finishSoundRef.current = false;
  }, [finished, status, play]);

  async function handleStart() {
    if (starting) return;
    setStarting(true);
    setError(null);
    unlockAudio();
    const supabase = createBrowserSupabaseClient();
    const { error: rpcError } = await supabase.rpc("start_game", { p_game_id: gameId });
    if (rpcError) {
      setError(rpcError.message || "Could not start the game.");
      setStarting(false);
      return;
    }
    play("start");
    setStarting(false);
  }

  async function handleNext() {
    if (advancing) return;
    setAdvancing(true);
    setError(null);
    const supabase = createBrowserSupabaseClient();
    const { data, error: rpcError } = await supabase.rpc("advance_question", { p_game_id: gameId });
    if (rpcError) {
      setError(rpcError.message || "Could not advance.");
      setAdvancing(false);
      return;
    }
    const row = (data ?? {}) as { finished?: boolean };
    if (row.finished) {
      setStatus("finished");
    } else {
      play("start");
    }
    setAdvancing(false);
  }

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

  const ranked = [...players]
    .sort((a, b) => b.score - a.score || a.joined_at.localeCompare(b.joined_at))
    .map((p, i) => ({ ...p, rank: i + 1 }));
  const top3 = ranked.slice(0, 3);
  const reconnecting = offline || channelDown;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-[max(5rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="mt-5 flex items-center justify-end">
        <SoundToggle enabled={soundOn} onToggle={toggleSound} />
      </div>

      {reconnecting ? (
        <div
          role="status"
          className="mt-3 rounded-2xl border border-sun-400/40 bg-sun-400/15 px-4 py-2.5 text-center text-sm font-bold text-sun-400"
        >
          Connection lost. Reconnecting…
        </div>
      ) : null}

      <div className="mt-3 rounded-[2rem] border border-white/10 bg-stage-800/70 p-5 text-center shadow-2xl shadow-black/40 sm:p-10">
        <p className="font-display text-sm font-semibold tracking-[0.2em] text-sun-400 uppercase">Join code</p>
        <p className="mt-2 font-display text-5xl font-bold tracking-[0.12em] text-white sm:text-7xl sm:tracking-[0.25em]">
          {joinCode}
        </p>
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
          ) : playing ? (
            <span className="rounded-full bg-sun-400/20 px-3 py-1 text-xs font-bold text-sun-400">In progress</span>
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
              <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sun-400 font-display text-sm font-bold text-stage-900">
                  {i + 1}
                </span>
                <CharacterAvatar
                  characterId={p.character_id}
                  color={p.character_color}
                  item={p.character_item}
                  size={40}
                  forcePicture={i >= 12}
                />
                <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">{p.nickname}</span>
              </li>
            ))}
          </ul>
        )}

        {playing && currentQuestion ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-stage-900/50 p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-sm font-bold text-white/60">
                Question {currentIndex + 1} of {totalQuestions}
              </p>
              <div className="flex items-center gap-2">
                <span
                  role="timer"
                  className={`font-display text-2xl font-bold tabular-nums ${expired ? "text-answer-red" : "text-sun-400"}`}
                >
                  {remaining}s
                </span>
              </div>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-linear ${
                  expired ? "bg-answer-red" : remaining <= 5 ? "bg-sun-400" : "bg-answer-green"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-3 font-display text-xl font-semibold text-white">{currentQuestion.text}</p>
            <p className="mt-2 text-sm text-white/60">
              Answered: <span className="font-bold text-white">{answeredCount}</span> / {players.length}
            </p>

            <div className="mt-4 space-y-2">
              {(currentQuestion.options ?? []).map((opt, oi) => {
                const style = answerStyle(oi);
                const correct = expired && opt.is_correct;
                return (
                  <div
                    key={opt.id}
                    className={`flex items-center gap-3 rounded-2xl bg-gradient-to-br p-3 shadow-md shadow-black/20 transition ${style.tile} ${style.text} ${correct ? "ring-4 ring-white" : ""}`}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-black/15">
                      <AnswerShape shape={style.shape} className="h-5 w-5 drop-shadow" />
                    </span>
                    <span className="min-w-0 flex-1 font-display text-base font-semibold">{opt.text}</span>
                    {correct ? <span className="text-xs font-extrabold">Correct</span> : null}
                  </div>
                );
              })}
            </div>

            {expired ? (
              <div className="mt-5">
                <p className="font-display text-sm font-bold tracking-wide text-sun-400 uppercase">Scoreboard</p>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {ranked.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sun-400 font-display text-xs font-bold text-stage-900">
                        {p.rank}
                      </span>
                      <CharacterAvatar
                        characterId={p.character_id}
                        color={p.character_color}
                        item={p.character_item}
                        size={p.rank <= 3 ? 52 : 36}
                        forcePicture={p.rank > 12}
                      />
                      <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">{p.nickname}</span>
                      <span className="font-display text-base font-bold text-sun-400">{p.score}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {finished ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-stage-900/50 p-5">
            <p className="text-center font-display text-sm font-bold tracking-[0.2em] text-sun-400 uppercase">Final top 3</p>
            {top3.length ? (
              <ol className="mt-4 grid gap-2">
                {top3.map((p) => (
                  <li
                    key={p.id}
                    className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                      p.rank === 1 ? "border-sun-400/70 bg-sun-400/15" : "border-white/10 bg-white/5"
                    }`}
                  >
                    <span
                      className={`grid h-9 w-9 place-items-center rounded-full font-display text-sm font-bold ${
                        p.rank === 1 ? "bg-sun-400 text-stage-900" : "bg-white/15 text-white"
                      }`}
                    >
                      {p.rank}
                    </span>
                    <CharacterAvatar
                      characterId={p.character_id}
                      color={p.character_color}
                      item={p.character_item}
                      size={72}
                    />
                    <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-white">{p.nickname}</span>
                    <span className="font-display text-lg font-bold text-sun-400">{p.score}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-center text-sm text-white/60">No players in this game.</p>
            )}
            {ranked.length > 3 ? (
              <ul className="mt-3 grid gap-1.5">
                {ranked.slice(3).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm">
                    <span className="w-5 text-center font-display font-bold text-white/60">{p.rank}</span>
                    <CharacterAvatar characterId={p.character_id} color={p.character_color} item={p.character_item} size={32} forcePicture={p.rank > 20} />
                    <span className="min-w-0 flex-1 truncate font-display font-semibold text-white">{p.nickname}</span>
                    <span className="font-display font-bold text-sun-400">{p.score}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-answer-red/25 px-4 py-3 text-sm font-bold text-white">{error}</p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!playing && !finished ? (
            <button
              type="button"
              onClick={handleStart}
              disabled={starting || players.length === 0}
              className="rounded-2xl bg-sun-400 px-6 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {starting ? "Starting…" : "Start game"}
            </button>
          ) : null}

          {playing ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={advancing}
              className="rounded-2xl bg-sun-400 px-6 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none disabled:cursor-wait disabled:opacity-50"
            >
              {advancing ? "…" : currentIndex + 1 >= totalQuestions ? "Finish game" : "Next question"}
            </button>
          ) : null}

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