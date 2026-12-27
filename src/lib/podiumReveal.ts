export const PODIUM_STEP_MS=1450;
export function podiumOrder(count:number):number[]{
  return Array.from({length:Math.min(3,Math.max(0,count))},(_,i)=>i).reverse();
}
export function hasEqualScore<T extends {score:number}>(players:readonly T[],index:number){
  return players.some((p,i)=>i!==index&&p.score===players[index]?.score);
}
