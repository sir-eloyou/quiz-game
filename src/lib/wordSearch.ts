export type Board = { size: number; letters: string; count: number };
export const sizes: Record<string, number> = {
  Easy: 6,
  Medium: 8,
  Hard: 10,
  Expert: 12,
};
export const words = (raw: string[]) =>
  raw.map((x) => x.trim().normalize("NFC").toUpperCase()).filter(Boolean);
export function wordIssue(key: string[], extras: string[], level = "Medium") {
  const all = words([...key, ...extras]),
    n = sizes[level] || 8;
  if (!words(key).length || words(key).length > 6)
    return "Enter 1–6 answers separated by commas.";
  if (all.length > n)
    return "Use at most " + n + " words including distractors.";
  if (all.some((w) => !new RegExp("^[A-ZÑ]{2," + n + "}$").test(w)))
    return "Use 2–" + n + " letters per word (A–Z or Ñ).";
  if (new Set(all).size !== all.length) return "Use each word only once.";
  return "";
}
export function line(n: number, a: number, b: number) {
  const dx = (b % n) - (a % n),
    dy = Math.floor(b / n) - Math.floor(a / n);
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return [];
  return Array.from(
    { length: Math.max(Math.abs(dx), Math.abs(dy)) + 1 },
    (_, i) => a + i * (Math.sign(dx) + n * Math.sign(dy)),
  );
}
function directions(n: number) {
  const d = [
    [1, 0],
    [0, 1],
  ];
  if (n >= 8) d.push([1, 1], [-1, 1]);
  return n >= 10 ? [...d, ...d.map(([x, y]) => [-x, -y])] : d;
}
function paths(n: number, length: number) {
  const results: number[][] = [];
  for (const [x, y] of directions(n))
    for (let a = 0; a < n * n; a++) {
      const col = (a % n) + x * (length - 1),
        row = Math.floor(a / n) + y * (length - 1);
      if (col >= 0 && row >= 0 && col < n && row < n)
        results.push(line(n, a, row * n + col));
    }
  return results;
}
export function findWord(board: Board, w: string) {
  return (
    paths(board.size, w.length).find((p) =>
      p.every((i, j) => board.letters[i] === w[j]),
    ) ?? []
  );
}
export function generateBoard(
  key: string[],
  extras: string[] = [],
  level = "Medium",
  random = Math.random,
): Board {
  const error = wordIssue(key, extras, level);
  if (error) throw Error(error);
  const n = sizes[level] || 8;
  const list = words([...key, ...extras])
    .map((w) => ({ w, r: random() }))
    .sort((a, b) => b.w.length - a.w.length || a.r - b.r);
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const letters = Array(n * n).fill("");
  const rows = Array.from({ length: n }, (_, i) => i);
  for (const { w } of list) {
    const options = paths(n, w.length).filter((p) =>
      p.every((i, j) => !letters[i] || letters[i] === w[j]),
    );
    if (!options.length) {
      // A separate row per word always fits the validated size.
      letters.fill("");
      for (const { w } of list) {
        const row = rows.splice(Math.floor(random() * rows.length), 1)[0];
        const start = row * n + Math.floor(random() * (n - w.length + 1));
        [...w].forEach((c, i) => (letters[start + i] = c));
      }
      break;
    }
    pick(options).forEach((i, j) => (letters[i] = w[j]));
  }
  return {
    size: n,
    count: words(key).length,
    letters: letters
      .map((c) => c || pick([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]))
      .join(""),
  };
}
