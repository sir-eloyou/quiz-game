import type { State } from "./model";
import { demoRandom } from "../lib/scriptureDemo";

function shuffled(size: number, random: () => number) {
  const values = Array.from({ length: size }, (_, i) => i + 1);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}
const lines = Array.from({ length: 5 }, (_, i) =>
  Array.from({ length: 5 }, (_, j) => 5 * i + j),
);
const paths = [
  ...lines,
  ...lines.map((_, i) => lines.map((row) => row[i])),
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

// Pure projection of Rehearsal's released rounds. No second score ledger.
// Match classroom_bingo.sql: distinct column ranges, no free center, one
// draw without replacement per qualifying round, stop after a line.
export function bingoLayout(seed: number, count: number, teams: number) {
  const random = demoRandom(seed ^ 0x1d715);
  const card = () => {
    const cols = lines.map((_, i) =>
      shuffled(15, random)
        .slice(0, 5)
        .map((n) => n + i * 15),
    );
    return lines.flatMap((_, r) => cols.map((col) => col[r]));
  };
  return Array.from({ length: teams || count }, (_, i) => ({
    members: Array.from({ length: count }, (_, n) => n).filter(
      (n) => (teams ? n % teams : n) === i,
    ),
    cards: teams ? [card()] : [card(), card()],
    bag: shuffled(75, random),
  }));
}
export function bingoView(
  s: State,
  layout: ReturnType<typeof bingoLayout>,
  player: boolean,
): NonNullable<State["bingo"]> {
  const teamCount = s.teamCount || 0;
  const winners: string[] = [];
  let draws = 0;
  let near = 0;
  let progress = 0;
  const nearLetters = new Set<string>();
  let seat: NonNullable<State["bingo"]>["seat"] = null;
  const spotlightCandidates:{card:number[];marked:number[];away:number;name:string;lastDraw:number|null}[]=[];
  layout.forEach(({ members, cards, bag }, i) => {
    const drawn: number[] = [];
    let lastDraw = null,
      won = false;
    for (const idx of s.bingoDrawRounds ?? s.gradedRounds ?? []) {
      if (won) break;
      const hits = members.filter((n) => s.board[n].rounds?.[idx]?.[0]).length;
      if (hits * 2 < members.length) continue;
      const ball = bag[drawn.length];
      drawn.push(ball);
      draws++;
      if (idx === s.idx) lastDraw = ball;
      won = cards.some((card) =>
        paths.some((line) => line.every((k) => drawn.includes(card[k]))),
      );
    }
    for(const card of cards){const gap=Math.min(...paths.map(line=>line.filter(k=>!drawn.includes(card[k])).length));progress=Math.max(progress,(5-gap)*20);}
    if (won) winners.push(teamCount ? "Team " + (i + 1) : s.board[i].name);
    else {
      let close=false;
      for(const card of cards)for(const line of paths){
        const missing=line.filter(k=>!drawn.includes(card[k]));
        if(missing.length===1){close=true;nearLetters.add("BINGO"[missing[0]%5]);}
      }
      if(s.phase==="reveal"||s.phase==="finished"){
        // One candidate per player/team, regardless of how many cards they own.
        const choices=cards.map(card=>({card,away:Math.min(...paths.map(line=>line.filter(k=>!drawn.includes(card[k])).length))}))
          .filter(c=>c.away>=1&&c.away<=5).sort((a,b)=>a.away-b.away);
        if(choices.length){const {card,away}=choices[0];spotlightCandidates.push({card:[...card],marked:card.filter(n=>drawn.includes(n)),away,name:teamCount?"Team "+(i+1):s.board[i].name,lastDraw});}
      }
      if(close)near++;
    }
    if (player && i === 0)
      seat = {
        cards,
        drawn,
        won,
        lastDraw,
        extraStatus: "none",
        team: teamCount ? 0 : undefined,
      };
  });
  const nearCandidates=spotlightCandidates.filter(c=>c.away<=2);
  const markedCandidates=spotlightCandidates.filter(c=>c.marked.length>0);
  const candidates=nearCandidates.length?nearCandidates:markedCandidates.length?markedCandidates:spotlightCandidates;
  const spotlight=candidates.length?candidates[Math.floor(demoRandom(((s.idx+1)*7919)^(layout[0]?.bag[0]??0))()*candidates.length)]:null;
  return {
    seat,
    spotlight,
    signal:{letters:[..."BINGO"].filter(l=>nearLetters.has(l)),near,progress},
    winners,
    draws,
    teamCount,
    cycle: s.bingoOvertime?1:0,
    canOvertime: false,
    casual: false,
    canReserve: false,
    extraCost: 0,
    winnerBonus: 0,
    overtime: !!s.bingoOvertime,
    leaders: s.board.map((p) => ({
      id: p.id,
      name: p.name,
      points: p.score,
      correct: p.hits || 0,
    })),
  };
}
