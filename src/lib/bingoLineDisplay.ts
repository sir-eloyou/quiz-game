// Track the actual squares in the strongest line. The BINGO indicator fills
// left to right by count, regardless of which positions were marked.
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

/** B-I-N-G-O is a five-step progress meter, not a map of card columns. */
export function bingoProgressLetters(percent:number):boolean[] {
 const count=Math.max(0,Math.min(5,Math.floor((Number.isFinite(percent)?percent:0)/20)));
 return Array.from({length:5},(_,i)=>i<count);
}
