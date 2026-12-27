// Presentation state only; score and server transitions remain authoritative.
export const RACE_MOVE_MS=1750;
export const RACE_READING_MS=1400;
export const RACE_REDUCED_MS=1000;
// Count actually painted time, not time spent backgrounded, frozen, or waiting
// for React to mount. A slow visible frame can contribute at most 100 ms.
export function raceFrameElapsed(elapsed:number,previous:number|null,current:number,visible:boolean){
 return elapsed+(visible&&previous!==null?Math.max(0,Math.min(100,current-previous)):0);
}
export type RacePresentation={key:string;cycle:number;complete:boolean;settled:boolean};
export function nextRacePresentation(previous:RacePresentation|null,key:string|null):RacePresentation|null{
 if(key===null)return null;
 return previous?.key===key?previous:{key,cycle:0,complete:false,settled:false};
}
export function finishRacePresentation(previous:RacePresentation|null,key:string,cycle:number):RacePresentation|null{
 if(previous?.key!==key||previous.cycle!==cycle||previous.complete)return previous;
 return {...previous,complete:true,settled:true};
}
export function replayRacePresentation(previous:RacePresentation|null):RacePresentation|null{
 if(!previous?.complete)return previous;
 return {...previous,cycle:previous.cycle+1,complete:false,settled:false};
}

// Playback completion does not dismiss manual host review. Distinguish the
// visual lifecycle from the teacher's deliberate return to the answer results.
export function settleRacePresentation(previous:RacePresentation|null,key:string,cycle:number):RacePresentation|null{
 if(previous?.key!==key||previous.cycle!==cycle||previous.complete||previous.settled)return previous;
 return {...previous,settled:true};
}
export function shouldAutoReturnRace(p:RacePresentation|null,auto:boolean,paused:boolean){
 return !!p?.settled&&!p.complete&&auto&&!paused;
}
