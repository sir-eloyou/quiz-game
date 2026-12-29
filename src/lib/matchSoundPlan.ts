import type {SoundName} from "./sounds";
import type {TvTug} from "./tvAction";
export type MatchSoundFrame={phase:string;round:number;left:number;mode:string;submitted?:boolean;points?:number;players?:{name:string;score:number}[];action?:{kind:string}|TvTug};
export type MatchCue={name:SoundName;delay?:number};
export function matchSoundPlan(previous:MatchSoundFrame|undefined,next:MatchSoundFrame,spectator:boolean):MatchCue[]{
 // Initial and reconnect snapshots are display-only; never replay a missed cue.
 if(!previous)return [];
 const sameRound=previous.round===next.round;
 const entered=previous.phase!==next.phase||!sameRound;
 if(entered&&next.phase==="countdown")return [{name:"start"}];
 if(entered&&next.phase==="open"&&previous.phase==="reveal"&&!sameRound)return [{name:"start"}];
 if(next.phase==="open"&&sameRound&&previous.phase==="open"&&previous.left>3000&&next.left<=3000&&next.left>0)return [{name:"tick"}];
 if(next.phase==="reveal"&&entered&&sameRound&&previous.phase==="open"){
  const earned=!spectator&&next.submitted&&typeof next.points==="number";
  const first:SoundName=earned?(next.points!>0?"correct":"wrong"):"reveal";
  const result:MatchCue[]=[{name:first}];
  const racing=next.mode==="racing"||next.mode==="Racing";
  const increased=!!next.players?.some(p=>{const old=previous.players?.find(s=>s.name===p.name);return old&&p.score>old.score});
  if(racing&&increased)result.push({name:"rise",delay:400});
  if((next.mode==="tug"||next.mode==="Tug of War")&&next.action?.kind==="tug"&&"sides" in next.action&&next.action.sides.some(s=>s.roundHits>0))result.push({name:"tug",delay:400});
  return result;
 }
 if(entered&&next.phase==="finished"&&["open","reveal"].includes(previous.phase))return [{name:"finish"}];
 return [];
}
