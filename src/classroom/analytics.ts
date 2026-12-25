import type { Game, Question, Quiz } from "./model";

export const graded = (q: Question) =>
  !q.skipped && !["Poll", "Word cloud"].includes(q.kind);

export function summarize(game: Game) {
  const indices = game.quiz.questions.flatMap((q, i) => (graded(q) ? [i] : []));
  let correct = 0;
  for (const p of game.players)
    for (const i of indices) if (p.answers[i]?.correct) correct++;
  const total = indices.length * game.players.length;
  return {
    game,
    indices,
    correct,
    total,
    accuracy: total ? correct / total : null,
  };
}

export function analyze(
  games: Game[],
  group: string,
  subject: string,
  quarter: string,
) {
  const rounds = games
    .filter(
      (g) =>
        g.phase === "finished" &&
        !g.archived &&
        g.roster.id === group &&
        (!subject || g.quiz.subject === subject) &&
        (!quarter || g.quiz.quarter === quarter),
    )
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .map(summarize);
  let present = 0,
    seats = 0,
    correct = 0,
    total = 0;
  for (const r of rounds) {
    present += r.game.players.length;
    seats += r.game.roster.students.length;
    correct += r.correct;
    total += r.total;
  }
  return { rounds, present, seats, correct, total };
}

export function breakdown(round: ReturnType<typeof summarize>) {
  const { game, indices } = round;
  const names = new Map(game.roster.students.map((s) => [s.id, s.name]));
  const attended = new Set(game.players.map((p) => p.student));
  const absent = game.roster.students.filter((s) => !attended.has(s.id));
  const rows = indices
    .map((i) => {
      const wrong: string[] = [],
        blank: string[] = [];
      let correct = 0;
      for (const p of game.players) {
        const a = p.answers[i],
          name = names.get(p.student) ?? p.name;
        if (a?.correct) correct++;
        else if (a?.correct === false) wrong.push(name);
        else blank.push(name);
      }
      return {
        i,
        q: game.quiz.questions[i],
        wrong,
        blank,
        correct,
        accuracy: game.players.length ? correct / game.players.length : null,
      };
    })
    .sort((a, b) => a.correct - b.correct || a.i - b.i);
  return { rows, absent };
}

// A hosted snapshot has shuffled puzzle options and temporary image URLs.
// Restore editable fields on a copy so saving never changes the source quiz.
export function reviewQuiz(quiz: Quiz, selected: number[]): Quiz {
  const copy = structuredClone(quiz);
  copy.id = crypto.randomUUID();
  copy.title = "Review · " + quiz.title;
  delete copy.teamCount;
  copy.archived = false;
  copy.questions = copy.questions.filter(
    (q, i) => selected.includes(i) && graded(q),
  );
  if (!copy.questions.length) throw Error("Choose a graded question.");
  for (const q of copy.questions) {
    delete q.bank;
    if (q.kind === "Puzzle")
      q.options.sort((a, b) => q.key.indexOf(a.id) - q.key.indexOf(b.id));
    for (const field of [q, ...q.options]) {
      if (field.path) field.image = field.path;
      delete field.path;
    }
  }
  return copy;
}
