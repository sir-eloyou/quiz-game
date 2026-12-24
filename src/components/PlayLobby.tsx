"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { answerStyle } from "@/lib/answer";
import { AnswerShape } from "@/components/AnswerShape";

type StoredPlayer = { playerId: string; gameId: string; nickname: string; quizTitle?: string };

type ScoreboardRow = { id: string; nickname: string; score: number; rank: number };

type YouResult = {
  answered: boolean;
  option_index: number | null;
  is_correct: boolean | null;
  points: number | null;
  score: number;
  rank: number | null;
};

type CurrentQuestion = {
  status: string;
  current_question_index?: number;
  total_questions?: number;
  question_id?: string;
  text?: string;
  time_limit?: number;
  options?: { index: number; text: string }[];
  question_started_at?: string | null;
  revealed?: boolean;
  correct_index?: number | null;
  scoreboard?: ScoreboardRow[] | null;
  you?: YouResult | null;
};

export function PlayLobby({ code }: { code: string }) {
  const [stored, setStored] = useState<StoredPlayer | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [players, setPlayers] = useState<{ id: string; nickname: string }[]>([]);
  const [status, setStatus] = useState<string>("lobby");
  const [quizTitle, setQuizTitle] = useState<string>("");
  const [question, setQuestion] = useState<CurrentQuestion | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const revealFetchRef = useRef(false);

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

  // Load game + players + current question.
  useEffect(() => {
    if (!stored) return;
    const supabase = createBrowserSupabaseClient();
    let cancelled = false;

    async function loadGame() {
      if (stored!.quizTitle) setQuizTitle(stored!.quizTitle);

      const { data: ps } = await supabase
        .from("players")
        .select("id, nickname")
        .eq("game_id", stored!.gameId)
        .order("joined_at", { ascending: true });
      if (!cancelled && ps) setPlayers(ps as { id: string; nickname: string }[]);

      await refreshQuestion(stored!.gameId, stored!.playerId, supabase, cancelled);
    }

    async function refreshQuestion(
      gameId: string,
      playerId: string,
      sb: ReturnType<typeof createBrowserSupabaseClient>,
      cancelFlag: boolean
    ) {
      const { data } = await sb.rpc("get_current_question", { p_game_id: gameId, p_player_id: playerId });
      if (cancelFlag) return;
      const q = (data ?? null) as CurrentQuestion | null;
      setQuestion(q);
      if (q?.status) setStatus(q.status);
    }

    loadGame();

    const channel = supabase
      .channel(`play-game:${code}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${stored.gameId}` }, async (payload) => {
        const n = payload.new as { status?: string };
        if (n.status) setStatus(n.status);
        setSubmitted(false);
        await refreshQuestion(stored!.gameId, stored!.playerId, supabase, false);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `game_id=eq.${stored.gameId}` }, async () => {
        const { data } = await supabase
          .from("players")
          .select("id, nickname")
          .eq("game_id", stored!.gameId)
          .order("joined_at", { ascending: true });
        if (data) setPlayers(data as { id: string; nickname: string }[]);
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [stored, code]);

  // Reset submitted when question changes.
  useEffect(() => {
    setSubmitted(false);
    revealFetchRef.current = false;
  }, [question?.question_id]);

  // Timer tick.
  useEffect(() => {
    timerRef.current = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  function remainingSeconds(): number {
    if (!question?.question_started_at || !question.time_limit) return question?.time_limit ?? 0;
    const start = new Date(question.question_started_at).getTime();
    const elapsed = Math.floor((now - start) / 1000);
    return Math.max(0, question.time_limit - elapsed);
  }

  const remaining = remainingSeconds();
  const expired = remaining <= 0;
  const playing = status === "playing";
  const finished = status === "finished";

  // When the timer runs out, fetch reveal data (correct answer, score, rank).
  useEffect(() => {
    if (!stored || !playing || !question?.question_id) return;
    if (!expired || question.revealed) return;
    if (revealFetchRef.current) return;
    revealFetchRef.current = true;
    const sb = createBrowserSupabaseClient();
    sb.rpc("get_current_question", { p_game_id: stored.gameId, p_player_id: stored.playerId }).then(({ data }) => {
      if (data) setQuestion(data as CurrentQuestion);
      revealFetchRef.current = false;
    });
  }, [stored, playing, expired, question?.revealed, question?.question_id]);

  async function handleAnswer(optionIndex: number) {
    if (submitting || submitted || !stored || !question?.question_id) return;
    setSubmitting(true);
    setError(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: rpcError } = await supabase.rpc("submit_answer", {
        p_player_id: stored.playerId,
        p_question_id: question.question_id,
        p_option_index: optionIndex,
      });
      if (rpcError) {
        setError(rpcError.message || "Could not submit answer.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Could not submit answer. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  }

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
          <Link href="/join" className="mt-6 inline-block rounded-2xl bg-sun-400 px-5 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none">
            Join a game
          </Link>
        </div>
      </main>
    );
  }

  const title = quizTitle || stored.quizTitle || "Quiz";
  const you = question?.you ?? null;
  const scoreboard = question?.scoreboard ?? [];
  const correctIndex = question?.correct_index ?? null;
  const revealed = Boolean(question?.revealed);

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
            {finished ? "Final results" : "Players"}{" "}
            {!finished ? <span className="text-white/50">({(scoreboard.length ? scoreboard : players).length})</span> : null}
          </h2>
          {finished ? (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/70">Finished</span>
          ) : playing ? (
            <span className="rounded-full bg-sun-400/20 px-3 py-1 text-xs font-bold text-sun-400">In progress</span>
          ) : (
            <span className="rounded-full bg-answer-green/20 px-3 py-1 text-xs font-bold text-[#7ef0b0]">Waiting</span>
          )}
        </div>

        {status === "lobby" ? (
          <p className="mt-3 text-sm text-white/60">Waiting for the host to start the game…</p>
        ) : null}

        {playing && question?.question_id ? (
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-white/60">
                Question {(question.current_question_index ?? 0) + 1} of {question.total_questions ?? 0}
              </p>
              <span className={`font-display text-2xl font-bold ${expired ? "text-answer-red" : "text-sun-400"}`}>
                {remaining}s
              </span>
            </div>
            <p className="mt-3 font-display text-xl font-semibold text-white">{question.text}</p>

            {revealed ? (
              <div className="mt-4">
                <div className="rounded-2xl border border-white/10 bg-stage-900/50 p-4">
                  <p className="font-display text-sm font-bold tracking-wide text-sun-400 uppercase">Correct answer</p>
                  <p className="mt-1 font-display text-lg font-semibold text-white">
                    {(question.options ?? []).find((o) => o.index === correctIndex)?.text ?? "—"}
                  </p>
                </div>

                {you ? (
                  <div
                    className={`mt-3 rounded-2xl border px-4 py-4 text-center ${
                      you.is_correct
                        ? "border-answer-green/40 bg-answer-green/15"
                        : "border-answer-red/40 bg-answer-red/15"
                    }`}
                  >
                    <p className="font-display text-lg font-bold text-white">
                      {you.is_correct
                        ? "Correct!"
                        : you.answered
                          ? "Wrong answer"
                          : "You did not answer"}
                    </p>
                    {you.is_correct && you.points != null ? (
                      <p className="mt-1 font-display text-base font-bold text-[#7ef0b0]">+{you.points} points</p>
                    ) : null}
                    <p className="mt-2 text-sm text-white/70">
                      Score: <span className="font-bold text-white">{you.score}</span>
                      {you.rank ? (
                        <>
                          {" "}
                          · Rank <span className="font-bold text-white">#{you.rank}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                ) : null}

                <ul className="mt-4 grid gap-2">
                  {scoreboard.map((p) => (
                    <li
                      key={p.id}
                      className={`flex items-center gap-3 rounded-2xl border px-4 py-2.5 ${
                        p.id === stored.playerId ? "border-sun-400/60 bg-sun-400/10" : "border-white/10 bg-white/5"
                      }`}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-sun-400 font-display text-xs font-bold text-stage-900">
                        {p.rank}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                        {p.nickname}
                        {p.id === stored.playerId ? <span className="ml-2 text-xs font-bold text-sun-400">(you)</span> : null}
                      </span>
                      <span className="font-display text-base font-bold text-sun-400">{p.score}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : submitted ? (
              <div className="mt-4 rounded-2xl border border-answer-green/40 bg-answer-green/15 px-4 py-6 text-center">
                <p className="font-display text-lg font-bold text-[#7ef0b0]">Answer submitted</p>
                <p className="mt-1 text-sm text-white/60">Waiting for the next question…</p>
              </div>
            ) : expired ? (
              <div className="mt-4 rounded-2xl border border-answer-red/40 bg-answer-red/15 px-4 py-6 text-center">
                <p className="font-display text-lg font-bold text-[#ffb3bf]">Time&apos;s up</p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(question.options ?? []).map((opt) => {
                  const style = answerStyle(opt.index);
                  return (
                    <button
                      key={opt.index}
                      type="button"
                      onClick={() => handleAnswer(opt.index)}
                      disabled={submitting}
                      className={`flex items-center gap-3 rounded-2xl bg-gradient-to-br p-4 shadow-md shadow-black/20 transition active:scale-[0.98] disabled:opacity-60 ${style.tile} ${style.text}`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/15">
                        <AnswerShape shape={style.shape} className="h-5 w-5 drop-shadow" />
                      </span>
                      <span className="min-w-0 flex-1 text-left font-display text-base font-semibold sm:text-lg">{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {finished ? (
          <div className="mt-4">
            {you ? (
              <div className="mb-4 rounded-2xl border border-sun-400/40 bg-sun-400/10 px-4 py-4 text-center">
                <p className="text-sm text-white/70">Your final score</p>
                <p className="font-display text-4xl font-bold text-sun-400">{you.score}</p>
                {you.rank ? (
                  <p className="mt-1 text-sm text-white/70">
                    Rank <span className="font-bold text-white">#{you.rank}</span> of {scoreboard.length || players.length}
                  </p>
                ) : null}
              </div>
            ) : null}

            {scoreboard.length ? (
              <ol className="grid gap-2">
                {scoreboard.map((p) => (
                  <li
                    key={p.id}
                    className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                      p.rank <= 3 ? "border-sun-400/50 bg-sun-400/10" : "border-white/10 bg-white/5"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 place-items-center rounded-full font-display text-sm font-bold ${
                        p.rank === 1
                          ? "bg-sun-400 text-stage-900"
                          : p.rank <= 3
                            ? "bg-white/20 text-white"
                            : "bg-white/10 text-white/70"
                      }`}
                    >
                      {p.rank}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                      {p.nickname}
                      {p.id === stored.playerId ? <span className="ml-2 text-xs font-bold text-sun-400">(you)</span> : null}
                    </span>
                    <span className="font-display text-base font-bold text-sun-400">{p.score}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-white/60">The game has ended. Thanks for playing!</p>
            )}
          </div>
        ) : null}

        {!finished ? (
          <ul className="mt-4 grid gap-2">
            {players.map((p) => (
              <li
                key={p.id}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${p.id === stored.playerId ? "border-sun-400/60 bg-sun-400/10" : "border-white/10 bg-white/5"}`}
              >
                <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                  {p.nickname}
                  {p.id === stored.playerId ? <span className="ml-2 text-xs font-bold text-sun-400">(you)</span> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-answer-red/25 px-4 py-3 text-sm font-bold text-white">{error}</p>
      ) : null}
    </main>
  );
}
