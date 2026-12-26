import { CHARACTERS, CHARACTER_ITEMS } from "@/lib/characters";
import {
  option,
  question,
  type Power,
  type Question,
  type State,
  type Row,
} from "./model";

const names =
  "Ari Bea Ciro Dara Eli Finn Gio Hana Ivo Jas Kai Lila Max Nia Oli Pia Quin Rio Sam Tala Uno Val Wes Xia Yuki Zia Nico Joy Rae Cole Dani Luc Una Theo Tess Lina Cy Jade Luis Chai Isla Jean Gab Mimi Noah Ace Leo Ash Nicolette Alex".split(
    " ",
  );

function sample(
  text: string,
  choices: string[],
  right: number[],
  kind: Question["kind"] = "Multiple choice",
): Question {
  const options = choices.map(option);
  return {
    ...question(kind),
    text,
    options,
    seconds: 12,
    key: right.map((i) => options[i].id),
  };
}

export function practiceSet() {
  return [
    sample(
      "Which planet is known as the Red Planet?",
      ["Venus", "Mars", "Saturn", "Mercury"],
      [1],
    ),
    sample(
      "Light travels faster than sound.",
      ["True", "False"],
      [0],
      "True / false",
    ),
    sample(
      "Which numbers are prime?",
      ["9", "11", "13", "15"],
      [1, 2],
      "Multiple select",
    ),
    sample("What is 15% of 200?", ["15", "20", "25", "30"], [3]),
    sample(
      "Which ocean is the largest?",
      ["Pacific", "Arctic", "Indian", "Atlantic"],
      [0],
    ),
  ];
}

// A rehearsal owns only in-memory data. No classroom tokens, RPC calls or writes.
export class Rehearsal {
  private rounds = practiceSet();
  private started = 0;
  private frozen = 0;
  private answers: { ms: number; value: string[]; correct: boolean }[] = [];
  private state: State;
  constructor(count: number, teamCount = 0, racing = false) {
    const board: Row[] = names.slice(0, count).map((name, i) => {
      const hero = CHARACTERS[i % CHARACTERS.length];
      return {
        id: String(i),
        team: teamCount ? i % teamCount : null,
        name,
        look: {
          characterId: hero.id,
          color: hero.defaultColor,
          item: CHARACTER_ITEMS[Math.floor(i / 4) % 4].id,
        },
        score: 0,
        previous: 0,
        streak: 0,
        answered: false,
      };
    });
    this.state = {
      host: true,
      racing,
      distance: this.rounds.length * 1000,
      powers: {},
      teamCount,
      mine: "",
      idx: -1,
      phase: "lobby",
      title: "Quick quiz",
      total: this.rounds.length,
      left: 0,
      q: this.rounds[0],
      board,
    };
  }
  read(): State {
    const s = this.state;
    if (s.phase !== "open") return s;
    const elapsed = (this.frozen || performance.now()) - this.started;
    return {
      ...s,
      paused: !!this.frozen,
      countdown: Math.max(0, -elapsed),
      left: Math.max(0, s.q.seconds * 1000 - Math.max(0, elapsed)),
      board: s.board.map((p, i) => ({
        ...p,
        answered: elapsed >= this.answers[i].ms,
      })),
    };
  }
  // The demo host can try powers for the first simulated runner.
  usePower(power: Power) {
    const s = this.read();
    if (
      !s.racing ||
      s.phase !== "open" ||
      s.paused ||
      s.countdown ||
      !s.left ||
      s.board[0].answered ||
      s.powers?.[power] !== undefined ||
      Object.values(s.powers || {}).includes(s.idx)
    )
      return;
    this.state.powers = { ...s.powers, [power]: s.idx };
    if (power === "hint") {
      const wrong = s.q.options.filter((o) => !s.q.key.includes(o.id));
      this.state.eliminated = wrong.slice(0, 2).map((o) => o.id);
      if (!this.answers[0].correct) this.answers[0].value = [wrong[2].id];
    }
  }
  control(op: string) {
    const s = this.read();
    if (op === "pause") {
      this.frozen = performance.now();
      return;
    }
    if (op === "resume") {
      this.started += performance.now() - this.frozen;
      this.frozen = 0;
      return;
    }
    if (s.phase === "open") {
      this.frozen = 0;
      const skip = op === "skip";
      this.state = {
        ...s,
        paused: false,
        powers: skip
          ? Object.fromEntries(
              Object.entries(s.powers || {}).filter(([, idx]) => idx !== s.idx),
            )
          : s.powers,
        eliminated: undefined,
        phase: "reveal",
        q: { ...s.q, skipped: skip },
        board: s.board.map((p, i) => {
          if (skip) return { ...p, answered: false };
          if (!p.answered) return { ...p, streak: 0 };
          const a = this.answers[i];
          const power = s.racing
            ? i === 0
              ? (Object.keys(s.powers || {}) as Power[]).find(
                  (k) => s.powers?.[k] === s.idx,
                )
              : s.idx === i % 5
                ? "double"
                : s.idx === (i + 1) % 5
                  ? "shield"
                  : undefined
            : undefined;
          const points = a.correct
            ? Math.round(1000 - (500 * a.ms) / (s.q.seconds * 1000)) *
              (power === "double" ? 2 : 1)
            : 0;
          const streak = a.correct
            ? p.streak + 1
            : power === "shield"
              ? p.streak
              : 0;
          return {
            ...p,
            score: p.score + points,
            streak,
            last: { ...a, points, streak, power },
          };
        }),
      };
      return;
    }
    const idx = s.idx + 1,
      q = this.rounds[idx];
    if (!q) {
      this.state = { ...s, phase: "finished" };
      return;
    }
    this.started = performance.now() + (idx === 0 ? 3000 : 0);
    const wrong = q.options.filter((o) => !q.key.includes(o.id));
    this.answers = s.board.map((_, i) => {
      const correct = Math.random() < 0.68;
      return {
        ms:
          s.racing && i === 0
            ? 6500
            : Math.round(600 + Math.random() * q.seconds * 740),
        correct,
        value: correct
          ? q.key
          : [wrong[Math.floor(Math.random() * wrong.length)].id],
      };
    });
    this.state = {
      ...s,
      idx,
      q,
      phase: "open",
      board: s.board.map((p) => ({
        ...p,
        previous: p.score,
        last: undefined,
        answered: false,
      })),
    };
  }
}
