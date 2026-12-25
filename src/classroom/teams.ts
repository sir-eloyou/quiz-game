export const teams = [
  { name: "Blaze", symbol: "✦", color: "#ff997e" },
  { name: "Tide", symbol: "≈", color: "#58efd8" },
  { name: "Bolt", symbol: "ϟ", color: "#ffdc63" },
  { name: "Orbit", symbol: "◉", color: "#c8a4ff" },
];

type Member = {
  team?: number | null;
  score: number;
  previous?: number;
  name: string;
  id: string;
};
export function teamScores(count: number, players: Member[]) {
  const rows = teams.slice(0, count).map((team, index) => {
    const members = players.filter((p) => p.team === index);
    const average = (key: "score" | "previous") =>
      members.reduce((sum, p) => sum + (p[key] ?? 0), 0) /
      (members.length || 1);
    return {
      ...team,
      index,
      members,
      score: average("score"),
      previous: average("previous"),
    };
  });
  // Rank on the full average. Rounding is only for display.
  return rows
    .map((row) => {
      const rank = 1 + rows.filter((t) => t.score > row.score).length;
      const before = 1 + rows.filter((t) => t.previous > row.previous).length;
      return { ...row, rank, gain: before - rank };
    })
    .sort((a, b) => a.rank - b.rank);
}
