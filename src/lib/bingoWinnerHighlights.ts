export type BingoWinnerCard={name:string;card:number[];marked:number[];coins:number|null;xp:number|null};
export type HighlightPlayer={name:string;score:number;characterId?:string;color?:string;face?:string;hair?:string;outfit?:string;item?:string;rewards?:string};
export type WinnerHighlight={player:HighlightPlayer;rank:number;bingo?:BingoWinnerCard};

// Names are unique within a classroom room. Keep podium order, then append
// every other verified Bingo winner once, in final score order.
export function bingoWinnerQueue(players:readonly HighlightPlayer[],winners:readonly BingoWinnerCard[]):WinnerHighlight[]{
 const ranked=[...players].sort((a,b)=>b.score-a.score);
 const byName=new Map(winners.map(w=>[w.name.toLocaleLowerCase(),w]));
 const queue:WinnerHighlight[]=[];
 for(const [i,player] of ranked.entries()){
  const bingo=byName.get(player.name.toLocaleLowerCase());
  if(i<3||bingo)queue.push({player,rank:i+1,bingo});
 }
 return queue;
}
export function validWinnerCards(value:unknown):BingoWinnerCard[]{
 if(!Array.isArray(value))return [];
 return value.filter((v):v is BingoWinnerCard=>!!v&&typeof v.name==="string"&&v.name.length<=40&&
  Array.isArray(v.card)&&v.card.length===25&&new Set(v.card).size===25&&v.card.every((n:unknown)=>Number.isInteger(n)&&Number(n)>=1&&Number(n)<=75)&&
  Array.isArray(v.marked)&&v.marked.every((n:unknown)=>v.card.includes(n))&&
  (v.coins===null||Number.isInteger(v.coins)&&v.coins>=0)&&(v.xp===null||Number.isInteger(v.xp)&&v.xp>=0));
}
