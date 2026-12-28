import type { Question, State } from "./model";

// Tab-local, best effort. Never block play if the browser has disabled storage.
export function readSession(key: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (saved && Number.isFinite(saved.expires) && saved.expires > Date.now())
      return saved.value;
  } catch {}
  return null;
}
export function writeSession(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify({ expires: Date.now() + 2 * 60 * 60 * 1000, value }),
      );
    return true;
  } catch {
    return false;
  }
}

export type Draft = { code: string; seat: string; idx: number };
const draftKey = (code: string) => "quiz.draft.v1:" + code;
export function writeDraft(draft: Draft, values: string[]) {
  return writeSession(
    draftKey(draft.code),
    values.some(Boolean)
      ? { ...draft, values: Array.from(values, (x) => x ?? "") }
      : null,
  );
}
export function clearStaleDraft(code: string, s: State) {
  const key = draftKey(code),
    saved = readSession(key);
  if (
    !saved ||
    saved.seat !== s.mine ||
    saved.idx !== s.idx ||
    s.phase !== "open" ||
    s.left <= 0 ||
    s.board.find((p) => p.id === s.mine)?.answered
  )
    writeSession(key, null);
}
export function readDraft(draft: Draft, q: Question): string[] {
  const saved = readSession(draftKey(draft.code));
  if (
    !saved ||
    saved.seat !== draft.seat ||
    saved.idx !== draft.idx ||
    !Array.isArray(saved.values) ||
    !saved.values.every((v: unknown) => typeof v === "string")
  )
    return [];
  const values: string[] = saved.values;
  switch (q.kind) {
    case "Word Scramble":
    case "Mystery Word": return values.slice(0,1).map(v=>v.slice(0,q.wordLength));
    case "Memory Match":return [...new Set(values.filter(v=>q.bank?.includes(v)))];
    case "Speed Hunt":
    case "Word search":return [...new Set(values.filter(v=>/^[A-ZÑ]{2,12}$/.test(v)))].slice(0,q.grid?.count??0);
    case "Matching":
      return values
        .slice(0, q.options.length)
        .map((v) => (q.bank?.includes(v) ? v : ""));
    case "Type answer":
    case "Word cloud":
      return values.slice(0, 1).map((v) => v.slice(0, 120));
    case "Pin image":
      return values.length === 2 &&
        values.every((v) => /^\d+(\.\d+)?$/.test(v) && Number(v) <= 100)
        ? values
        : [];
    default: {
      const valid = [...new Set(values)].filter((v) =>
        q.options.some((o) => o.id === v),
      );
      return q.kind === "Multiple select" || q.kind === "Puzzle"
        ? valid
        : valid.slice(0, 1);
    }
  }
}
