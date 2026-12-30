export type Lesson = {
  name: string;
  unit: "page" | "slide" | "section";
  units: string[];
};
export const limit = 24000;
export function parseRange(raw: string, total: number) {
  const chosen = new Set<number>();
  if (!raw.trim()) return { chosen, error: "" };
  const spans: number[][] = [];
  for (const part of raw.split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match)
      return { chosen, error: "Use numbers and ranges such as 2–5, 8." };
    const a = Number(match[1]),
      b = Number(match[2] ?? match[1]);
    if (a < 1 || b > total || b < 1 || a > total)
      return { chosen, error: "Enter numbers from 1 to " + total + "." };
    if (a > b) return { chosen, error: "Put the smaller number first." };
    spans.push([a, b]);
  }
  let last = 0;
  for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
    for (let n = Math.max(a, last + 1); n <= b; n++) chosen.add(n);
    last = Math.max(last, b);
  }
  return { chosen, error: "" };
}
export function formatRange(numbers: Set<number>) {
  const result: string[] = [];
  const sorted = [...numbers].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    result.push(start === sorted[i] ? String(start) : start + "–" + sorted[i]);
  }
  return result.join(", ");
}
export function assemble(units: string[], chosen: Set<number>) {
  return units.filter((v, i) => v && chosen.has(i + 1)).join("\n");
}
export function firstFit(units: string[]) {
  let size = 0;
  for (let i = 0; i < units.length; i++) {
    if (units[i]) size += units[i].length + (size ? 1 : 0);
    if (size > limit) return i;
  }
  return units.length;
}
