export type RankedScore = { id: string; score: number };
// Ranking order is supplied by the existing game logic; do not recalculate
// ties or mutate authoritative scores. Only actual score increases qualify.
export function rankGains<T extends RankedScore>(
  current: readonly T[], previous: readonly T[], previousScore: (entry: T) => number = (entry) => entry.score,
): Map<string, number> {
  const old = new Map(previous.map((p, i) => [p.id, { rank: i, score: previousScore(p) }]));
  const gains = new Map<string, number>();
  current.forEach((p, i) => {
    const prior = old.get(p.id);
    if (prior && prior.rank > i && p.score > prior.score) gains.set(p.id, prior.rank - i);
  });
  return gains;
}
