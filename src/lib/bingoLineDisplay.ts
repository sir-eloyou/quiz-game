// Map the five positions of a card's strongest line to B-I-N-G-O.
// A letter represents a position along that line, not a probability.
const rows=Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>r*5+c));
const lines=[...rows,...Array.from({length:5},(_,c)=>rows.map(r=>r[c])),[0,6,12,18,24],[4,8,12,16,20]];
export type SpotlightCard={card:number[];marked:number[]};
export function spotlightLine(value:SpotlightCard|null|undefined) {
 if(!value||!Array.isArray(value.card)||value.card.length!==25||!Array.isArray(value.marked))return null;
 const marked=new Set(value.marked);
 let cells=lines[0],filled:number[]=[];
 for(const line of lines){
  const positions=line.flatMap((cell,slot)=>marked.has(value.card[cell])?[slot]:[]);
  if(positions.length>filled.length){cells=line;filled=positions;}
 }
 return {cells,filled,percent:filled.length*20};
}
