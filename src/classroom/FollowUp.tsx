"use client";
import { useMemo, useState } from "react";
import { buildFollowUp, missedQuestions } from "@/lib/followUp";
import type { Game, Quiz } from "./model";
import "./follow-up.css";

export function FollowUp({
  game,
  create,
  demo = false,
}: {
  game: Game;
  demo?: boolean;
  create: (quiz: Quiz) => void;
}) {
  const list = useMemo(() => missedQuestions(game), [game]);
  const total = game.players.length;
  const focus = list.filter((t) => t.hits * 100 < total * 60);
  const [selected, pick] = useState(() =>
    (focus.length ? focus : list).map((t) => t.i),
  );
  if (!list.length) return null;
  return (
    <details className="sheet noPrint follow-up">
      <summary>
        Build a follow-up quiz{" "}
        <small>{list.length} questions with missed answers</small>
      </summary>
      <div className="stack">
        <p>
          {demo
            ? "Sample results from 10 players. Add questions to the temporary practice quiz below."
            : "Start with the hardest questions. Your new quiz opens in the editor with speed and streak bonuses off. The original quiz and grades stay unchanged."}
        </p>
        <div className="line">
          <button
            disabled={!focus.length}
            onClick={() => pick(focus.map((t) => t.i))}
          >
            Below 60% ({focus.length})
          </button>
          <button onClick={() => pick(list.map((t) => t.i))}>Select all</button>
          <button onClick={() => pick([])}>Clear</button>
        </div>
        <div className="follow-list">
          {list.map(({ q, i, hits }) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={selected.includes(i)}
                onChange={(e) =>
                  pick(
                    e.target.checked
                      ? [...selected, i]
                      : selected.filter((n) => n !== i),
                  )
                }
              />
              <span>
                Q{i + 1} · {q.text}
                <small>
                  {q.kind} · {q.difficulty || "Standard"}
                </small>
              </span>
              <strong>
                {hits}/{total} correct
              </strong>
            </label>
          ))}
        </div>
        <button
          className="primary"
          disabled={!selected.length}
          onClick={() => create(buildFollowUp(game, selected))}
        >
          {demo ? "Add to practice quiz" : "Open in editor"} ({selected.length})
        </button>
      </div>
    </details>
  );
}
