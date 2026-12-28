import type { Game, Question, Player } from "../classroom/model";

// Ignore answer shuffling and temporary URLs. Keep puzzle order and matching pairs significant.
function signature(q: Question) {
  if (q.skipped || ["Poll", "Word cloud"].includes(q.kind)) return;
  const options = q.options
    .map((o, i) =>
      JSON.stringify([
        o.id,
        o.text,
        o.path || o.image || "",
        q.kind === "Matching" ? q.key[i] : null,
      ]),
    )
    .sort();
  const key =
    q.kind === "Matching"
      ? []
      : ["Multiple select", "Type answer"].includes(q.kind)
        ? [...q.key].sort()
        : q.key;
  return JSON.stringify([
    q.kind,
    q.text,
    q.path || q.image || "",
    options,
    key,
  ]);
}
function indexQuestions(questions: Question[]) {
  const map = new Map<string, number>();
  questions.forEach((q, i) => {
    const key = signature(q);
    if (key) map.set(key, map.has(key) ? -1 : i);
  });
  return map;
}
export function earlierGame(first: Game, last: Game) {
  return (
    first.phase === "finished" &&
    last.phase === "finished" &&
    !!first.roster.id &&
    first.roster.id === last.roster.id &&
    first.code !== last.code &&
    Date.parse(first.created) < Date.parse(last.created)
  );
}
function participants(game: Game) {
  const ids = new Map<string, Player | null>();
  for (const player of game.players) {
    if (player.student)
      ids.set(player.student, ids.has(player.student) ? null : player);
  }
  return ids;
}
export function compareGames(first: Game, last: Game) {
  if (!earlierGame(first, last)) return;
  const original = indexQuestions(first.quiz.questions);
  const items = [...indexQuestions(last.quiz.questions)].flatMap(([key, i]) => {
    const j = original.get(key);
    return j === undefined || j < 0 || i < 0
      ? []
      : [{ i, j, text: last.quiz.questions[i].text, before: 0, after: 0 }];
  });
  if (!items.length) return;
  const prior = participants(first);
  const students = [...participants(last)].flatMap(([id, p]) => {
    const old = prior.get(id);
    if (!old || !p) return [];
    let before = 0,
      after = 0;
    for (const item of items) {
      if (old.answers[item.j]?.correct === true) {
        item.before++;
        before++;
      }
      if (p.answers[item.i]?.correct === true) {
        item.after++;
        after++;
      }
    }
    return [{ id, name: p.name, before, after }];
  });
  if (!students.length) return;
  return {
    items,
    students,
    before: items.reduce((n, x) => n + x.before, 0),
    after: items.reduce((n, x) => n + x.after, 0),
    total: items.length * students.length,
  };
}
