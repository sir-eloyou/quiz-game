export const REVEAL_TIMING={before:1000,move:3800,settled:650,fade:420} as const;
export const REVEAL_DURATION=REVEAL_TIMING.before+REVEAL_TIMING.move+REVEAL_TIMING.settled+REVEAL_TIMING.fade;
export type CeremonyGate={key:string;complete:boolean};
export function ceremonyKey(idx:number,phase:string,host:boolean,count:number):string|null{
  return host&&phase==="reveal"&&count>0?"reveal:"+idx:null;
}
export function nextCeremonyGate(previous:CeremonyGate|null,key:string|null,enabled:boolean):CeremonyGate|null{
  if(!key)return null;
  if(previous?.key===key)return previous;
  return {key,complete:!enabled};
}
export function holdAdvance(gate:CeremonyGate|null,key:string|null):boolean{
  return !!key&&gate?.key===key&&!gate.complete;
}
