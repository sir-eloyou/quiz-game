export const challenges = ["standard", "remix", "survival", "quest"] as const;
export type Challenge = (typeof challenges)[number];
export type Bonus =
  "final" | "mystery50" | "mystery100" | "double" | "comeback";
export function active(mode?: Challenge) {
  return !!mode && mode !== "standard";
}
export function bonusFor(
  mode: Challenge | undefined,
  index: number,
  total: number,
  draw: () => number,
): Bonus | undefined {
  if (!active(mode)) return;
  if (index === total - 1) return "final";
  if (mode !== "remix") return;
  if (index % 3 === 0) return draw() < 0.5 ? "mystery50" : "mystery100";
  return index % 3 === 1 ? "double" : "comeback";
}
export function challengePoints(
  base: number,
  bonus: Bonus | undefined,
  behind: boolean,
  double: boolean,
) {
  return (
    base * (double || bonus === "final" || bonus === "double" ? 2 : 1) +
    (bonus === "mystery50"
      ? 50
      : bonus === "mystery100"
        ? 100
        : bonus === "comeback" && behind
          ? 250
          : 0)
  );
}
export function questProgress(seats: number, rounds: number, hits: number) {
  const goal = Math.ceil(seats * rounds * 0.6);
  const count = Math.min(3, goal);
  const targets = Array.from({ length: count }, (_, i) =>
    Math.ceil((goal * (i + 1)) / count),
  );
  const cleared = targets.filter((n) => hits >= n).length;
  return { goal, cleared, count, next: targets[cleared] ?? goal };
}
