import type { Game, Question, Quiz } from "../classroom/model";

export function missedQuestions(game: Game) {
  if (game.phase !== "finished" || !game.players.length) return [];
  return game.quiz.questions
    .flatMap((q, i) => {
      if (q.skipped || ["Poll", "Word cloud"].includes(q.kind)) return [];
      const hits = game.players.filter((p) => p.answers[i]?.correct).length;
      return hits === game.players.length ? [] : [{ i, hits, q }];
    })
    .sort((a, b) => a.hits - b.hits || a.i - b.i);
}

// A hosted snapshot may contain shuffled puzzles and temporary signed media URLs.
function restoreImage(field: { path?: string; image?: string }) {
  if (field.path) {
    field.image = field.path;
    delete field.path;
  }
}
export function editableQuestion(source: Question) {
  const q = structuredClone(source);
  delete q.bank;
  delete q.grid;
  delete q.skipped;
  restoreImage(q);
  q.options.forEach(restoreImage);
  if (q.kind === "Puzzle") {
    const order = q.key;
    q.options.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    q.key = [];
  }
  if (q.kind === "Matching") {
    q.options.forEach((o, i) => {
      o.match = q.key[i] ?? o.match;
    });
    q.key = [];
  }
  return q;
}
export function buildFollowUp(game: Game, selected: number[]): Quiz {
  const questions = missedQuestions(game)
    .filter((t) => selected.includes(t.i))
    .map((t) => editableQuestion(t.q));
  if (!questions.length) throw Error("Select a question to practice.");
  const { title, subject, grade, quarter } = game.quiz;
  return {
    id: crypto.randomUUID(),
    followUpSource: { code: game.code, created: game.created },
    title: title + " · Follow-up",
    subject,
    grade,
    quarter,
    speed: false,
    bonus: false,
    mix: false,
    shuffle: false,
    questions,
  };
}
