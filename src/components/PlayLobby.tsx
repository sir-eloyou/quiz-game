"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { answerStyle } from "@/lib/answer";
import { AnswerShape } from "@/components/AnswerShape";
import { useQuizSounds } from "@/lib/sounds";
import { SoundToggle } from "@/components/SoundToggle";
import { CharacterAvatar } from "@/components/CharacterAvatar";

type StoredPlayer = {
  playerId: string;
  gameId: string;
  nickname: string;
  quizTitle?: string;
  characterId?: string;
  characterColor?: string;
  characterItem?: string;
};

type LobbyPlayer = {
  id: string;
  nickname: string;
  character_id?: string;
  character_color?: string;
  character_item?: string;
};

type ScoreboardRow = {
  id: string;
  nickname: string;
  score: number;
  rank: number;
  character_id?: string;
  character_color?: string;
  character_item?: string;
};

type YouResult = {
  answered: boolean;
  option_index: number | null;
  is_correct: boolean | null;
  points: number | null;
  score: number;
  rank: number | null;
  character_id?: string;
  character_color?: string;
  character_item?: string;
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
  const { enabled: soundOn, toggle: toggleSound, play } = useQuizSounds();
  const [stored, setStored] = useState<StoredPlayer | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [status, setStatus] = useState<string>("lobby");
  const [quizTitle, setQuizTitle] = useState<string>("");
  const [question, setQuestion] = useState<CurrentQuestion | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [channelDown, setChannelDown] = useState(false);
  const [now, setNow] = useState(Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const revealFetchRef = useRef(false);
  const revealSoundRef = useRef<string | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const finishSoundRef = useRef(false);
  const [cheerActive, setCheerActive] = useState(false);
  const [shakeActive, setShakeActive] = useState(false);
  const [topMoveActive, setTopMoveActive] = useState(false);
  const [movedUpPlayers, setMovedUpPlayers] = useState<Set<string>>(new Set());
  const prevRankRef = useRef<number | null>(null);
  const rankBaselineRef = useRef(false);
  const prevScoreboardRanksRef = useRef<Map<string, number>>(new Map());
  const scoreboardBaselineRef = useRef(false);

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

  // Load game + players + current question, keep in sync, and recover after refresh or disconnect.
  useEffect(() => {
    if (!stored) return;
    const supabase = createBrowserSupabaseClient();
    const me = stored;
    let cancelled = false;

    async function refreshAll() {
      if (cancelled) return;

      const { data: ps } = await supabase
        .from("players")
        .select("id, nickname, character_id, character_color, character_item")
        .eq("game_id", me.gameId)
        .order("joined_at", { ascending: true });
      if (cancelled) return;
      if (ps) setPlayers(ps as LobbyPlayer[]);

      const { data } = await supabase.rpc("get_current_question", {
        p_game_id: me.gameId,
        p_player_id: me.playerId,
      });
      if (cancelled) return;
      const q = (data ?? null) as CurrentQuestion | null;
      if (q) {
        setQuestion(q);
        if (q.status) setStatus(q.status);
      }
    }

    if (me.quizTitle) setQuizTitle(me.quizTitle);
    void refreshAll();

    const channel = supabase
      .channel(`play-game:${code}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${me.gameId}` },
        async (payload) => {
          const n = payload.new as { status?: string };
          if (n.status) setStatus(n.status);
          setSubmitted(false);
          await refreshAll();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `game_id=eq.${me.gameId}` },
        async () => {
          const { data } = await supabase
            .from("players")
            .select("id, nickname, character_id, character_color, character_item")
            .eq("game_id", me.gameId)
            .order("joined_at", { ascending: true });
          if (!cancelled && data) setPlayers(data as LobbyPlayer[]);
        },
      )
      .subscribe((channelStatus) => {
        if (cancelled) return;
        if (channelStatus === "SUBSCRIBED") {
          setChannelDown(false);
          void refreshAll();
        } else if (channelStatus === "CHANNEL_ERROR" || channelStatus === "TIMED_OUT") {
          setChannelDown(true);
        }
      });

    const onOnline = () => {
      setOffline(false);
      void refreshAll();
    };
    const onOffline = () => setOffline(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        void refreshAll();
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    if (typeof navigator !== "undefined") setOffline(!navigator.onLine);

    // Safety net: pick up changes even when Realtime drops.
    const poll = setInterval(() => {
      if (navigator.onLine) void refreshAll();
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [stored, code]);

  // Reset per-question state when the question changes (including after a refresh).
  useEffect(() => {
    setSubmitted(false);
    revealFetchRef.current = false;
    lastTickRef.current = null;
    setCheerActive(false);
    setShakeActive(false);
    setTopMoveActive(false);
    setMovedUpPlayers(new Set());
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
    return Math.min(question.time_limit, Math.max(0, question.time_limit - elapsed));
  }

  const remaining = remainingSeconds();
  const expired = remaining <= 0;
  const playing = status === "playing";
  const finished = status === "finished";
  const you = question?.you ?? null;
  const answered = submitted || Boolean(you?.answered);
  const revealed = Boolean(question?.revealed);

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

  // Tick sound during the last 5 seconds.
  useEffect(() => {
    if (!playing || revealed || expired) return;
    if (remaining > 0 && remaining <= 5 && lastTickRef.current !== remaining) {
      lastTickRef.current = remaining;
      play("tick");
    }
  }, [playing, revealed, expired, remaining, play]);

  // Correct or wrong sound once the answer is revealed.
  useEffect(() => {
    if (!revealed || !question?.question_id) return;
    if (revealSoundRef.current === question.question_id) return;
    revealSoundRef.current = question.question_id;
    play(you?.is_correct ? "correct" : "wrong");
  }, [revealed, question?.question_id, you?.is_correct, play]);

  // Reactions: Cheer on correct, shake on wrong, Top move on rank rise into/up top 3.
  // Gated by sessionStorage so a refresh does not replay.
  useEffect(() => {
    if (!revealed || !question?.question_id || !you) return;
    const qid = question.question_id;
    const ck = `reacted:${stored?.playerId}:${qid}:cheer`;
    const sk = `reacted:${stored?.playerId}:${qid}:shake`;
    const tk = `reacted:${stored?.playerId}:${qid}:topmove`;
    if (you.is_correct && !sessionStorage.getItem(ck) && !sessionStorage.getItem(sk)) {
      setCheerActive(true);
      sessionStorage.setItem(ck, "1");
    } else if (you.answered && !you.is_correct && !sessionStorage.getItem(sk) && !sessionStorage.getItem(ck)) {
      setShakeActive(true);
      sessionStorage.setItem(sk, "1");
      setTimeout(() => setShakeActive(false), 600);
    }
    // rank rise detection
    if (you.rank != null) {
      if (!rankBaselineRef.current) {
        rankBaselineRef.current = true;
        prevRankRef.current = you.rank;
      } else {
        const prev = prevRankRef.current;
        if (prev != null && you.rank < prev && !sessionStorage.getItem(tk)) {
          setTopMoveActive(true);
          play("rise");
          sessionStorage.setItem(tk, "1");
        }
        prevRankRef.current = you.rank;
      }
    }
  }, [revealed, question?.question_id, you?.is_correct, you?.answered, you?.rank, stored?.playerId]);

  // Scoreboard row move detection on player screen.
  useEffect(() => {
    const sb = question?.scoreboard;
    if (!revealed || !sb) return;
    const current = new Map(sb.map((r) => [r.id, r.rank]));
    if (!scoreboardBaselineRef.current) {
      scoreboardBaselineRef.current = true;
      prevScoreboardRanksRef.current = current;
      return;
    }
    const moved = new Set<string>();
    current.forEach((newRank, id) => {
      const prevRank = prevScoreboardRanksRef.current.get(id);
      if (prevRank != null && newRank < prevRank && newRank <= 3) moved.add(id);
    });
    if (moved.size > 0) setMovedUpPlayers(moved);
    prevScoreboardRanksRef.current = current;
  }, [revealed, question?.scoreboard]);

  // Finish sound when the game ends.
  useEffect(() => {
    if (finished && !finishSoundRef.current) {
      finishSoundRef.current = true;
      play("finish");
    }
  }, [finished, play]);

  async function handleAnswer(optionIndex: number) {
    if (submitting || answered || !stored || !question?.question_id) return;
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
  const scoreboard = question?.scoreboard ?? [];
  const correctIndex = question?.correct_index ?? null;
  const timeLimit = question?.time_limit ?? 0;
  const progress = timeLimit > 0 ? Math.min(100, Math.max(0, (remaining / timeLimit) * 100)) : 0;
  const reconnecting = offline || channelDown;

  return (
    <main className="mx-auto w-full max-w-md px-4 pt-4 pb-[max(5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <CharacterAvatar
            characterId={stored.characterId}
            color={stored.characterColor}
            item={stored.characterItem}
            size={36}
            turn
          />
          <p className="min-w-0 truncate text-sm font-bold text-white/65">
            <span className="text-white">{stored.nickname}</span> · Code{" "}
            <span className="tracking-[0.15em] text-white/85">{code}</span>
          </p>
        </div>
        <SoundToggle quiet={playing && !revealed} finished={finished} enabled={soundOn} onToggle={toggleSound} />
      </div>

      {reconnecting ? (
        <div
          role="status"
          className="mb-4 rounded-2xl border border-sun-400/40 bg-sun-400/15 px-4 py-2.5 text-center text-sm font-bold text-sun-400"
        >
          Connection lost. Reconnecting…
        </div>
      ) : null}

      {status === "lobby" ? (
        <>
          <div className="animate-pop rounded-3xl border border-white/10 bg-stage-800/70 p-6 text-center shadow-2xl shadow-black/40">
            <p className="font-display text-sm font-semibold tracking-[0.2em] text-sun-400 uppercase">You joined</p>
            <p className="mt-2 font-display text-2xl font-bold text-white">{stored.nickname}</p>
            <p className="mt-1 text-white/65">{title}</p>
            <p className="mt-4 text-sm text-white/60">Waiting for the host to start the game…</p>
          </div>

          <section className="mt-5 rounded-3xl border border-white/10 bg-stage-800/70 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">
                Players <span className="text-white/50">({players.length})</span>
              </h2>
              <span className="rounded-full bg-answer-green/20 px-3 py-1 text-xs font-bold text-[#7ef0b0]">Waiting</span>
            </div>
            <ul className="mt-4 grid gap-2">
              {players.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                    p.id === stored.playerId ? "border-sun-400/60 bg-sun-400/10" : "border-white/10 bg-white/5"
                  }`}
                >
                  <CharacterAvatar
                    characterId={p.character_id}
                    color={p.character_color}
                    item={p.character_item}
                    size={40}
                    forcePicture={i >= 12}
                  />
                  <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                    {p.nickname}
                    {p.id === stored.playerId ? <span className="ml-2 text-xs font-bold text-sun-400">(you)</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      {playing && question?.question_id ? (
        <section className="animate-pop rounded-3xl border border-white/10 bg-stage-800/70 p-4 shadow-2xl shadow-black/40 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-sm font-bold text-white/65">
              Question {(question.current_question_index ?? 0) + 1} of {question.total_questions ?? 0}
            </p>
            <span
              role="timer"
              className={`font-display text-2xl font-bold tabular-nums ${
                expired ? "text-answer-red" : remaining <= 5 ? "animate-pulse text-sun-400" : "text-sun-400"
              }`}
            >
              {remaining}s
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ease-linear ${
                expired ? "bg-answer-red" : remaining <= 5 ? "bg-sun-400" : "bg-answer-green"
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-4 font-display text-xl leading-snug font-semibold text-white sm:text-2xl">{question.text}</p>

          {revealed ? (
            <div className="mt-4">
              <div className="space-y-2">
                {(question.options ?? []).map((opt) => {
                  const style = answerStyle(opt.index);
                  const isCorrect = opt.index === correctIndex;
                  const isYours = Boolean(you?.answered) && you?.option_index === opt.index;
                  return (
                    <div
                      key={opt.index}
                      className={`flex items-center gap-2.5 rounded-2xl bg-gradient-to-br px-3 py-2.5 ${style.tile} ${style.text} ${
                        isCorrect || isYours ? "" : "opacity-45"
                      } ${isCorrect ? "ring-2 ring-white" : isYours ? "ring-2 ring-white/60" : ""}`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-black/15">
                        <AnswerShape shape={style.shape} className="h-4 w-4 drop-shadow" />
                      </span>
                      <span className="min-w-0 flex-1 font-display text-sm leading-tight font-semibold break-words">
                        {opt.text}
                      </span>
                      {isCorrect ? (
                        <span className="shrink-0 text-[11px] font-extrabold uppercase">Correct</span>
                      ) : isYours ? (
                        <span className="shrink-0 text-[11px] font-extrabold uppercase">Yours</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {you ? (
                <div
                  className={`mt-3 rounded-2xl border px-4 py-4 text-center ${
                    you.is_correct
                      ? "border-answer-green/40 bg-answer-green/15"
                      : you.answered
                        ? "border-answer-red/40 bg-answer-red/15"
                        : "border-sun-400/40 bg-sun-400/10"
                  }`}
                >
                  <div className={`mx-auto mb-2 w-20 ${shakeActive ? "animate-shake" : ""}`}>
                    <CharacterAvatar
                      characterId={you.character_id ?? stored.characterId}
                      color={you.character_color ?? stored.characterColor}
                      item={you.character_item ?? stored.characterItem}
                      size={80}
                      clip={
                        finished
                          ? you?.rank === 1
                            ? "Win"
                            : "Idle"
                          : revealed
                            ? topMoveActive
                              ? "Top move"
                              : cheerActive
                                ? "Cheer"
                                : "Idle"
                            : "Idle"
                      }
                      loop={Boolean(finished && you?.rank === 1)}
                      turn={!(cheerActive || topMoveActive || (finished && you?.rank === 1))}
                    />
                  </div>
                  <p className="font-display text-lg font-bold text-white">
                    {you.is_correct ? "Correct!" : you.answered ? "Wrong answer" : "You did not answer"}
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
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sun-400 font-display text-xs font-bold text-stage-900">
                      {p.rank}
                    </span>
                    <CharacterAvatar
                      characterId={p.character_id}
                      color={p.character_color}
                      item={p.character_item}
                      size={p.rank <= 3 ? 44 : 32}
                      clip={movedUpPlayers.has(p.id) ? "Top move" : "Idle"}
                      loop={false}
                      forcePicture={p.rank > 12}
                    />
                    <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-white">
                      {p.nickname}
                      {p.id === stored.playerId ? <span className="ml-2 text-xs font-bold text-sun-400">(you)</span> : null}
                    </span>
                    <span className="font-display text-base font-bold text-sun-400">{p.score}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : answered ? (
            <div className="mt-4 rounded-2xl border border-answer-green/40 bg-answer-green/15 px-4 py-6 text-center">
              <p className="font-display text-lg font-bold text-[#7ef0b0]">Answer submitted</p>
              <p className="mt-1 text-sm text-white/60">Waiting for the next question…</p>
            </div>
          ) : expired ? (
            <div className="mt-4 rounded-2xl border border-answer-red/40 bg-answer-red/15 px-4 py-6 text-center">
              <p className="font-display text-lg font-bold text-[#ffb3bf]">Time&apos;s up</p>
              <p className="mt-1 text-sm text-white/60">Checking the answer…</p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
              {(question.options ?? []).map((opt) => {
                const style = answerStyle(opt.index);
                return (
                  <button
                    key={opt.index}
                    type="button"
                    onClick={() => handleAnswer(opt.index)}
                    disabled={submitting}
                    className={`flex min-h-[6rem] touch-manipulation flex-col items-start justify-between gap-2 rounded-2xl bg-gradient-to-br p-3 text-left shadow-md shadow-black/20 transition select-none active:scale-[0.97] disabled:opacity-60 sm:min-h-[7rem] sm:p-4 ${style.tile} ${style.text}`}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-black/15">
                      <AnswerShape shape={style.shape} className="h-5 w-5 drop-shadow" />
                    </span>
                    <span className="w-full font-display text-sm leading-tight font-semibold break-words sm:text-base">
                      {opt.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error ? (
            <p role="alert" className="mt-4 rounded-xl bg-answer-red/25 px-4 py-3 text-sm font-bold text-white">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}

      {finished ? (
        <section className="animate-pop rounded-3xl border border-white/10 bg-stage-800/70 p-5 shadow-2xl shadow-black/40 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-white">Final results</h2>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/70">Finished</span>
          </div>

          {you ? (
            <div className="mt-4 mb-4 rounded-2xl border border-sun-400/40 bg-sun-400/10 px-4 py-4 text-center">
              <div className="mx-auto mb-2 w-24">
                <CharacterAvatar
                  characterId={you.character_id ?? stored.characterId}
                  color={you.character_color ?? stored.characterColor}
                  item={you.character_item ?? stored.characterItem}
                  size={96}
                  clip={you?.rank === 1 ? "Win" : "Idle"}
                  loop={you?.rank === 1}
                  turn={you?.rank !== 1}
                />
              </div>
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
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold ${
                      p.rank === 1
                        ? "bg-sun-400 text-stage-900"
                        : p.rank <= 3
                          ? "bg-white/20 text-white"
                          : "bg-white/10 text-white/70"
                    }`}
                  >
                    {p.rank}
                  </span>
                  <CharacterAvatar
                    characterId={p.character_id}
                    color={p.character_color}
                    item={p.character_item}
                    size={p.rank <= 3 ? 48 : 32}
                    clip={p.rank === 1 ? "Win" : "Idle"}
                    loop={p.rank === 1}
                    forcePicture={p.rank > 12}
                  />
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
        </section>
      ) : null}
    </main>
  );
}