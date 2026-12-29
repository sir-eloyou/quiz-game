import { memo } from "react";
import { summarize } from "./analytics";
import type { Game } from "./model";
import "./results.css";

export const ResultStats = memo(function ResultStats({ game }: { game: Game }) {
  const { correct, total } = summarize(game);
  return (
    <ResultNumbers
      count={game.players.length}
      enrolled={game.roster.students.length}
      phase={game.phase}
      guest_room={game.guest_room}
      correct={correct}
      total={total}
    />
  );
});

export function ResultNumbers({
  count,
  enrolled,
  guest_room,
  correct,
  total,
  phase,
}: {
  count: number;
  enrolled: number;
  guest_room?: boolean;
  correct: number;
  total: number;
  phase: string;
}) {
  const roster = !guest_room && enrolled > 0;
  const accuracy = total ? correct / total : null;
  const complete = phase === "finished";
  return (
    <div className="result-stats">
      <div>
        <small>{roster ? "Attendance" : "Players"}</small>
        <strong>
          {count}
          {roster && " / " + enrolled}
        </strong>
        <span>
          {!count
            ? complete
              ? "No participants"
              : "Waiting for players"
            : !complete
              ? "Joined"
              : roster
                ? Math.max(0, enrolled - count) + " absent"
                : "Guest game"}
        </span>
      </div>
      <div>
        <small>Accuracy</small>
        <strong>
          {complete && accuracy !== null
            ? +(accuracy * 100).toFixed(1) + "%"
            : "—"}
        </strong>
        <span>
          {!complete
            ? "Game in progress"
            : !count
              ? "No participants"
              : !total
                ? "No graded questions"
                : correct + " of " + total + " correct"}
        </span>
      </div>
    </div>
  );
}
