export type RecordsByRound = Record<number, [boolean, number, number]>;
type Seat = {
  name: string;
  rounds?: RecordsByRound | null;
  score: number;
  team?: number | null;
};
export function classAwards<T extends Seat>(players: T[], rounds: number[]) {
  const awards: { title: string; winners: T[]; detail: string }[] = [];
  if (!rounds.length || !players.length) return awards;
  const stats = players.map((p) => ({
    p,
    fast: Infinity,
    hits: 0,
    run: 0,
    best: 0,
    gain: 0,
    score: 0,
    early: 0,
    late: 0,
  }));
  const half = Math.floor(rounds.length / 2);
  const ranks = () =>
    stats.map((s) => 1 + stats.filter((t) => t.score > s.score).length);
  for (const [i, k] of rounds.entries()) {
    const old = ranks();
    stats.forEach((s) => {
      const a = s.p.rounds?.[k];
      s.score += a?.[2] ?? 0;
      if (!a?.[0]) {
        s.run = 0;
        return;
      }
      s.fast = Math.min(s.fast, a[1]);
      s.hits++;
      s.best = Math.max(s.best, ++s.run);
      if (i < half) s.early++;
      if (i >= rounds.length - half) s.late++;
    });
    const current = ranks();
    stats.forEach((s, j) => (s.gain = Math.max(s.gain, old[j] - current[j])));
  }
  function best(
    title: string,
    value: (s: (typeof stats)[number]) => number,
    detail: (n: number) => string,
  ) {
    const n = Math.max(...stats.map(value));
    if (n > 0)
      awards.push({
        title,
        winners: stats.filter((s) => value(s) === n).map((s) => s.p),
        detail: detail(n),
      });
  }
  best(
    "Lightning Mind",
    (s) => 1 / (s.fast + 1),
    (n) => ((1 / n - 1) / 1000).toFixed(2) + "s · fastest correct answer",
  );
  best(
    "Unstoppable",
    (s) => (s.best >= 2 ? s.best : 0),
    (n) => n + " correct in a row",
  );
  best(
    "Biggest Comeback",
    (s) => s.gain,
    (n) => "Up " + n + " in one round",
  );
  best(
    "Sharpshooter",
    (s) => s.hits,
    (n) => n + " / " + rounds.length + " correct",
  );
  best(
    "Perfect Scholar",
    (s) => (s.hits === rounds.length ? 1 : 0),
    () => "Every graded question correct",
  );
  best(
    "Never Give Up",
    (s) => s.late - s.early,
    (n) => n + " more correct in the last " + half + " than the first " + half,
  );
  best(
    "Team Hero",
    (s) => (s.p.team == null ? 0 : s.p.score),
    (n) => n.toLocaleString() + " points for the team",
  );
  return awards;
}
