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
  const winnerHighlights:NonNullable<State["bingo"]>["winnerHighlights"]=[];
  let near = 0, progress = 0;
  const nearLetters = new Set<string>();
  let seat: NonNullable<State["bingo"]>["seat"] = null;
  const spotlightCandidates:{card:number[];marked:number[];away:number;name:string;lastDraw:number|null}[]=[];
  // One room-wide bag and at most one released draw per round. Every card
  // uses the same marks, even when its owner did not answer correctly.
  const drawn:number[]=[];
  let lastDraw:number|null=null;
  for(const idx of s.bingoDrawRounds??s.gradedRounds??[]){
    const qualifies=teamCount
      ?layout.some(({members})=>members.length>0&&members.filter(n=>s.board[n].rounds?.[idx]?.[0]).length*2>=members.length)
      :s.board.some(p=>p.rounds?.[idx]?.[0]);
    if(!qualifies)continue;
    const ball=layout[0]?.bag[drawn.length];if(ball===undefined)break;
    drawn.push(ball);if(idx===s.idx)lastDraw=ball;
    if(layout.some(({cards})=>cards.some(card=>paths.some(line=>line.every(k=>drawn.includes(card[k]))))))break;
  }
  layout.forEach(({cards},i)=>{
    const won=cards.some(card=>paths.some(line=>line.every(k=>drawn.includes(card[k]))));
    let close=false;
    for(const card of cards){
      const gaps=paths.map(line=>line.filter(k=>!drawn.includes(card[k])));
      const gap=Math.min(...gaps.map(missing=>missing.length));
      progress=Math.max(progress,(5-gap)*20);
      for(const missing of gaps)if(!won&&missing.length===1){close=true;nearLetters.add("BINGO"[missing[0]%5]);}
      // Only display cards with at least one marked square in a line.
      if((s.phase==="reveal"||s.phase==="finished")&&gap>=0&&gap<=4){
        spotlightCandidates.push({card:[...card],marked:card.filter(n=>drawn.includes(n)),away:gap,name:teamCount?"Team "+(i+1):s.board[i].name,lastDraw});
      }
    }
    if(won){
      winners.push(teamCount?"Team "+(i+1):s.board[i].name);
      const winning=cards.find(card=>paths.some(line=>line.every(k=>drawn.includes(card[k]))));
      if(winning)for(const member of layout[i].members)winnerHighlights.push({
       name:s.board[member].name,card:[...winning],marked:winning.filter(n=>drawn.includes(n)),coins:null,xp:null
      });
    }
    else if(close)near++;
    if(player&&i===0)seat={cards,drawn:[...drawn],won,lastDraw,extraStatus:"none",team:teamCount?0:undefined};
  });
  const bestGap=Math.min(...spotlightCandidates.map(c=>c.away));
  const candidates=spotlightCandidates.filter(c=>c.away===bestGap);
  const spotlight=candidates.length?candidates[Math.floor(demoRandom(((s.idx+1)*7919)^(layout[0]?.bag[0]??0))()*candidates.length)]:null;

  return {
    seat,
    spotlight,
    signal:{letters:[..."BINGO"].filter(l=>nearLetters.has(l)),near,progress},
    winners,
    winnerHighlights,
    draws:drawn.length,
    sharedDraws:true,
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
