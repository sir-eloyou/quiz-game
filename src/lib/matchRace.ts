import type {TvPlayer, TvRace} from "./tvAction";

// Public matchmaking RPCs release cumulative scores only after a round.
// Keep the last *observed* score frame; do not derive guesses from answers,
// timestamps, ranking or an unseen earlier round.
export type MatchRaceInput={round:number;total:number;phase:string;players:TvPlayer[]};
export type MatchRaceAction=TvRace & {source:"public-match";animate:boolean};
export type MatchRaceHistory={frame:MatchRaceInput;action:MatchRaceAction};
const safeScore=(p:TvPlayer)=>Math.max(0,Number.isFinite(p.score)?p.score:0);
const copies=(p:TvPlayer[])=>p.map(x=>({name:x.name,hero:x.hero,score:safeScore(x),ready:x.ready}));
export function matchRaceFrame(old:MatchRaceHistory|undefined,input:MatchRaceInput):MatchRaceHistory {
 const frame={round:input.round,total:input.total,phase:input.phase,players:copies(input.players)};
 const distance=Math.max(1,input.total*1000); // real public match maximum: 1000 per round
 const sameRound=old?.frame.round===input.round&&old.frame.total===input.total;
 const exactNames=(a:TvPlayer[],b:TvPlayer[])=>a.length===b.length&&new Set(a.map(x=>x.name)).size===a.length&&b.every(x=>a.some(y=>x.name===y.name&&x.hero===y.hero));
 const matched=!!old&&sameRound&&exactNames(old.frame.players,frame.players);
 // Duplicate reveal polls retain the exact original start positions. Joining
 // or reconnecting mid-reveal has no confirmed prior frame and settles in place.
 const sameReveal=matched&&old!.frame.phase==="reveal"&&frame.phase==="reveal";
 let previous=frame.players.map(({name,score})=>({name,score}));
 if(sameReveal)previous=old!.action.previous;
 else if(matched&&old!.frame.phase==="open"&&frame.phase==="reveal"&&frame.players.every(p=>p.score>=old!.frame.players.find(x=>x.name===p.name)!.score))previous=old!.frame.players.map(({name,score})=>({name,score}));
 const animate=frame.phase==="reveal"&&frame.players.some(p=>p.score>(previous.find(x=>x.name===p.name)?.score??p.score));
 return {frame,action:{kind:"race",source:"public-match",distance,previous,animate}};
}
export function publicMatchRace(action:TvRace):action is MatchRaceAction{return action.source==="public-match"&&typeof action.animate==="boolean"}
