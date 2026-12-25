import type { Question } from "./model";
export const formats = [
  "Multiple choice",
  "True / false",
  "Multiple select",
  "Type answer",
] as const;
export const levels = ["Easy", "Medium", "Hard"];
export type Settings = {
  kind: (typeof formats)[number];
  language: string;
  grade: string;
  difficulty: string;
  count: number;
};
export type Draft = {
  text: string;
  choices: string[];
  answers: string[];
  explanation: string;
};
export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[?!.]+$/, "");
export function convert(
  d: Draft,
  kind: Settings["kind"],
  difficulty: string,
  seconds = 30,
): Question {
  const text = d.text.trim(),
    choices = d.choices.map((c) => c.trim()),
    answers = d.answers.map((c) => c.trim());
  if (!text || text.length > 1000)
    throw Error("Enter a question up to 1,000 characters.");
  if (!levels.includes(difficulty)) throw Error("Use Easy, Medium or Hard.");
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120)
    throw Error("Seconds must be 5–120.");
  if (
    !answers.length ||
    answers.some((a) => !a || a.length > 300) ||
    new Set(answers.map(normalize)).size !== answers.length
  )
    throw Error("Check for missing or repeated answers.");
  const options = choices.map((text) => ({
    id: crypto.randomUUID(),
    text,
    match: "",
  }));
  let key = answers;
  if (kind === "Type answer") {
    if (choices.length) throw Error("Leave choices blank for typed answers.");
  } else {
    if (
      choices.length < 2 ||
      choices.length > 6 ||
      choices.some((c) => !c || c.length > 300) ||
      new Set(choices.map(normalize)).size !== choices.length
    )
      throw Error("Use 2–6 distinct choices.");
    if (
      kind === "True / false" &&
      !["true|false", "tama|mali"].includes(choices.map(normalize).join("|"))
    )
      throw Error("Use True and False or Tama and Mali.");
    if (kind === "Multiple select" ? answers.length < 2 : answers.length !== 1)
      throw Error("Check the number of correct answers.");
    key = answers.map((a) => {
      const o = options.find((o) => normalize(o.text) === normalize(a));
      if (!o) throw Error("Answer does not match any choice.");
      return o.id;
    });
  }
  return {
    kind,
    text,
    options,
    key,
    note: d.explanation.trim(),
    points: 1000,
    seconds,
    difficulty,
  };
}

const stop = new Set(
  "this that these those their with from which what when where there than into have been were also through about para isang mga mula hindi ang siyang bilang dahil natin isang nito itong na at ay".split(
    " ",
  ),
);
const terms = (s: string) =>
  Array.from(
    s.matchAll(/[\p{L}\p{N}]+(?:[-.][\p{L}\p{N}]+)*/gu),
    (m) => m[0],
  ).filter(
    (w) => (w.length >= 4 || /^\d/.test(w)) && !stop.has(w.toLowerCase()),
  );
export function localDrafts(source: string, s: Settings) {
  const sentences = source
    .split(/(?<=[.!?])\s+|\n+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 18 && x.length <= 450);
  const words = Array.from(
    new Map(terms(source).map((w) => [normalize(w), w])).values(),
  );
  const result: Question[] = [];
  const fil = s.language === "Filipino";
  const seen = new Set<string>();
  for (const line of sentences) {
    const candidates = Array.from(new Set(terms(line))).sort(
      (a, b) => b.length - a.length,
    );
    const answer = candidates[0];
    if (!answer || seen.has(normalize(line))) continue;
    seen.add(normalize(line));
    const others = words.filter(
      (w) => !line.toLowerCase().includes(w.toLowerCase()),
    );
    const explanation =
      (fil ? "Ayon sa aralin, “" : "The lesson states, “") + line + "”";
    let choices: string[] = [],
      answers = [answer],
      text = line.replace(answer, "_____");
    if (s.kind === "True / false") {
      choices = fil ? ["Tama", "Mali"] : ["True", "False"];
      const change = result.length % 2 === 1 && others.length > 0;
      text = change ? line.replace(answer, others[0]) : line;
      answers = [choices[change ? 1 : 0]];
    } else if (s.kind !== "Type answer") {
      if (s.kind === "Multiple select") {
        const second = candidates.find(
          (w) => normalize(w) !== normalize(answer) && text.includes(w),
        );
        if (!second) continue;
        text = text.replace(second, "_____");
        answers.push(second);
      }
      const n = s.difficulty === "Easy" ? 2 : s.difficulty === "Medium" ? 3 : 4;
      const distractors = others.slice(0, Math.max(1, n - answers.length));
      if (!distractors.length) continue;
      choices = [...answers, ...distractors];
      for (let i = choices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [choices[i], choices[j]] = [choices[j], choices[i]];
      }
    }
    if (s.kind !== "True / false")
      text = (fil ? "Punan ang patlang. " : "Fill in the blank. ") + text;
    try {
      result.push(
        convert({ text, choices, answers, explanation }, s.kind, s.difficulty),
      );
    } catch {
      continue;
    }
    if (result.length >= s.count) break;
  }
  return result;
}

export const columns = [
  "Type",
  "Question",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "Answer",
  "Explanation",
  "Difficulty",
  "Seconds",
];
export function fromCells(cells: string[]) {
  const [type, text, ...rest] = cells.map((x) => x.trim());
  const kind = formats.find((k) => normalize(k) === normalize(type));
  if (!kind) throw Error("Unknown question type.");
  const [key, explanation, difficulty, seconds] = rest.slice(6);
  const choices = rest.slice(0, 6);
  while (choices.length && !choices.at(-1)) choices.pop();
  if (kind === "True / false" && !choices.length) choices.push("True", "False");
  const answers = key.split("|").map((k) => {
    const a = k.trim();
    if (kind !== "Type answer" && /^[A-F]$/i.test(a))
      return choices[a.toUpperCase().charCodeAt(0) - 65] || "";
    return a;
  });
  return convert(
    { text, choices, answers, explanation },
    kind,
    difficulty || "Medium",
    Number(seconds || 30),
  );
}
