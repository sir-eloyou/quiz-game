"use client";
import { useRef, useState } from "react";
import { checkPractice, reviewOrder } from "@/lib/classReview";
import {
  db,
  describe,
  signImages,
  type Game,
  type Quiz,
  type State,
  type Question,
} from "./model";
import { Picture, Response } from "./Question";
import "./class-review.css";

type Source = { game: Game } | { room: State; code: string; demo: boolean; demoQuestions?: Question[] };
type Deck = ReturnType<typeof reviewOrder>;

async function loadReview(source: Source) {
  if ("game" in source) {
    const { players, quiz } = source.game;
    return reviewOrder(
      (await signImages(quiz)).questions,
      players.length,
      (i) => players.filter((p) => p.answers[i]?.correct).length,
    );
  }
  const { room, code, demo } = source;
  if (!room.host || room.phase !== "finished") return [];
  let questions: Question[];
  if (demo) {
    // Use the exact seeded questions, option order and grid played in this demo.
    if (!source.demoQuestions) throw Error("Demo deck unavailable");
    questions = source.demoQuestions;
  } else {
    const { data, error } = await db()
      .from("desk_games")
      .select("quiz")
      .eq("code", code)
      .eq("phase", "finished")
      .single();
    if (error || !data) throw Error();
    questions = (await signImages(data.quiz as Quiz)).questions;
  }
  return reviewOrder(
    questions,
    room.board.length,
    (i) => room.board.filter((p) => p.rounds?.[i]?.[0]).length,
    room.gradedRounds,
  );
}

export function ClassReview(source: Source) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [deck, setDeck] = useState<Deck>();
  const [error, setError] = useState(false);
  const seats =
    "game" in source ? source.game.players.length : source.room.board.length;
  async function open() {
    const id = ++request.current;
    setDeck(undefined);
    setError(false);
    if (!dialog.current?.open) dialog.current?.showModal();
    try {
      const items = await loadReview(source);
      if (id === request.current) setDeck(items);
    } catch {
      if (id === request.current) setError(true);
    }
  }
  if (!seats) return null;
  return (
    <div className="noPrint">
      <button type="button" onClick={open} aria-haspopup="dialog">
        Review with class
      </button>
      <dialog
        className="class-review"
        ref={dialog}
        aria-label="Class review"
        onClose={() => {
          request.current++;
          setDeck(undefined);
        }}
      >
        <header>
          <strong>Class review</strong>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        {error ? (
          <p role="alert">
            Unable to load the quiz or its pictures.{" "}
            <button onClick={open}>Retry</button>
          </p>
        ) : !deck ? (
          <p role="status">Preparing questions…</p>
        ) : !deck.length ? (
          <p>No graded questions to review.</p>
        ) : (
          <Practice deck={deck} seats={seats} />
        )}
      </dialog>
    </div>
  );
}

function Practice({ deck, seats }: { deck: Deck; seats: number }) {
  const missed = deck.filter((t) => t.hits < seats);
  const [queue, setQueue] = useState<Deck>([]);
  const [again, setAgain] = useState<Deck>([]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<"correct" | "wrong" | "shown">();
  const title = useRef<HTMLHeadingElement>(null);
  function focus() {
    requestAnimationFrame(() => title.current?.focus());
  }
  function start(items: Deck) {
    setQueue(items);
    setAgain([]);
    setIndex(0);
    setResult(undefined);
    focus();
  }
  const item = queue[index];
  return (
    <div className="review-body stack">
      <h2 tabIndex={-1} ref={title}>
        {!queue.length
          ? "What should we revisit?"
          : !item
            ? "Review complete"
            : "Question " +
              (item.i + 1) +
              " · " +
              (index + 1) +
              " of " +
              queue.length}
      </h2>
      {!queue.length ? (
        <>
          <p>
            Hardest first · Practice together without changing grades or
            rankings.
          </p>
          {!!missed.length && (
            <button className="primary" onClick={() => start(missed)}>
              Practice missed questions ({missed.length})
            </button>
          )}
          <button onClick={() => start(deck)}>
            Practice all ({deck.length})
          </button>
          {deck.map((t) => (
            <button className="review-row" key={t.i} onClick={() => start([t])}>
              <span>
                Q{t.i + 1} · {t.q.text}
              </span>
              <small>
                {t.hits}/{seats} correct
              </small>
              <progress
                aria-label={"Question " + (t.i + 1) + " correct"}
                value={t.hits}
                max={seats}
              />
            </button>
          ))}
        </>
      ) : !item ? (
        <>
          <p>
            {queue.length - again.length} of {queue.length} answered correctly
            together. Original scores are unchanged.
          </p>
          {!!again.length && (
            <button className="primary" onClick={() => start(again)}>
              Try again ({again.length})
            </button>
          )}
          <button onClick={() => start([])}>Back to questions</button>
        </>
      ) : (
        <>
          <small>
            Original result · {item.hits} of {seats} correct
          </small>
          {!result ? (
            <>
              <Response
                key={item.i}
                q={item.q}
                send={(v) => {
                  setResult(checkPractice(item.q, v) ? "correct" : "wrong");
                  focus();
                }}
              />
              <button
                onClick={() => {
                  setResult("shown");
                  focus();
                }}
              >
                Reveal answer
              </button>
            </>
          ) : (
            <>
              <div role="status" className="review-answer">
                <strong>
                  {result === "correct"
                    ? "Correct!"
                    : result === "wrong"
                      ? "Let’s revisit this one"
                      : "Answer revealed"}
                </strong>
                <p>{item.q.text}</p>
                {item.q.kind === "Pin image" && item.q.image ? (
                  <Picture src={item.q.image} point={item.q.key} />
                ) : item.q.kind === "Matching" ? (
                  item.q.options.map((o, i) => (
                    <p key={o.id}>
                      {o.image && (
                        <img src={o.image} alt={"Choice " + (i + 1)} />
                      )}
                      {o.text} → {item.q.key[i]}
                    </p>
                  ))
                ) : (
                  <>
                    <b>{describe(item.q, item.q.key)}</b>
                    {item.q.key.map((id) => {
                      const o = item.q.options.find((o) => o.id === id);
                      return o?.image ? (
                        <img
                          key={id}
                          src={o.image}
                          alt={o.text || "Correct choice"}
                        />
                      ) : null;
                    })}
                  </>
                )}
                {item.q.note && <p>{item.q.note}</p>}
              </div>
              <button
                className="primary"
                onClick={() => {
                  if (result !== "correct") setAgain([...again, item]);
                  setIndex(index + 1);
                  setResult(undefined);
                  focus();
                }}
              >
                {index + 1 === queue.length
                  ? "Finish review"
                  : "Next review question"}
              </button>
            </>
          )}
          <button onClick={() => start([])}>Back to questions</button>
        </>
      )}
    </div>
  );
}
