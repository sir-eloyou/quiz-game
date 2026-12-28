import type { Question } from "../classroom/model";

export function reviewOrder(
  questions: Question[],
  seats: number,
  result: (index: number) => number,
  allowed?: number[],
) {
  if (!seats) return [];
  const included = allowed && new Set(allowed);
  return questions
    .flatMap((q, i) => {
      if (
        q.skipped ||
        ["Poll", "Word cloud"].includes(q.kind) ||
        (included && !included.has(i))
      )
        return [];
      return [{ q, i, hits: result(i) }];
    })
    .sort((a, b) => a.hits - b.hits || a.i - b.i);
}

export function checkPractice(
  q: Pick<Question, "kind" | "key">,
  values: string[],
) {
  const k = q.key;
  if (!k.length || !values.length) return false;
  switch (q.kind) {
    case "Poll":
    case "Word cloud":
      return false;
    case "Type answer":
      return k.some(
        (v) =>
          v.trim() && v.trim().toLowerCase() === values[0].trim().toLowerCase(),
      );
    case "Pin image":
      return (
        values.length === 2 &&
        values.every((v) => v.trim() && +v >= 0 && +v <= 100) &&
        (+values[0] - Number(k[0])) ** 2 + (+values[1] - Number(k[1])) ** 2 <=
          64
      );
    case "Speed Hunt":
    case "Memory Match":
    case "Word search":
    case "Multiple select":
      return (
        k.length === values.length &&
        k.every((v) => values.includes(v)) &&
        values.every((v) => k.includes(v))
      );
    default:
      return k.length === values.length && k.every((v, i) => values[i] === v);
  }
}
