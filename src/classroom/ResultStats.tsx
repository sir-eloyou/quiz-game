import { memo } from "react";
import { summarize } from "./analytics";
import type { Game } from "./model";
import "./results.css";

export const ResultStats = memo(function ResultStats({ game }: { game: Game }) {
  const count = game.players.length;
  const enrolled = game.roster.students.length;
  const roster = !game.guest_room && enrolled > 0;
  const { accuracy, correct, total } = summarize(game);
  const complete = game.phase === "finished";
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
});
