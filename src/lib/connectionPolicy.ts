// No score/timing authority here. Decisions only schedule reads and classify pending client writes.
export type ConnectionState={phase:string;left:number;countdown?:number;paused?:boolean;submitted?:boolean};
export function classroomPollDelay(state:ConnectionState,student:boolean,saver:boolean,hidden:boolean){
  if(state.countdown)return Math.min(student?750:250,state.countdown+25);
  if(state.phase==="finished")return 30000;
  const normal=1300;
  // After the deadline the teacher may hold the room open for manual reveal.
  // Only accelerate polling while approaching a future deadline.
  // Keep foreground host/active-answer responses responsive. Deliberately cap
  // low-bandwidth reads; never extend the authoritative server deadline.
  if(!student)return normal;
  if(state.phase==="open"&&!state.paused&&state.left>0)return Math.max(180,Math.min(state.left+50, saver&&state.submitted?2200:normal));
  return hidden?5000:saver?2400:normal;
}
export function matchPollDelay(state:ConnectionState,saver:boolean,hidden:boolean){
 const interval=hidden?5000:state.phase==="waiting"||state.submitted?saver?2400:1800:1050;
 return Math.max(180,Math.min(state.left+50,interval));
}
export type MatchPending={token:string;round:number;answer:string[]};
export function matchPendingOutcome(p:MatchPending|undefined,token:string,state:{phase:string;round:number;submitted:boolean;left:number}):"none"|"restore"|"discard"{
 if(!p)return "none";
 if(p.token!==token||p.round!==state.round||state.phase!=="open"||state.left<=0||state.submitted)return "discard";
 return "restore";
}
export function validPending(value:unknown):value is MatchPending{
 if(!value||typeof value!=="object")return false;
 const v=value as MatchPending;
 return typeof v.token==="string"&&v.token.length<=36&&Number.isInteger(v.round)&&v.round>=0&&Array.isArray(v.answer)&&v.answer.length>0&&v.answer.length<=12&&v.answer.every(a=>typeof a==="string"&&a.length<=120)&&JSON.stringify(v.answer).length<=1500;
}
