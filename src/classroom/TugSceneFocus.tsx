"use client";
import {LeaderboardCeremony} from "./LeaderboardCeremony";
import type {State} from "./model";

// Keep the authoritative rope and confirmed hit transition in the same
// focus dialog as the actual rankings. One presentation/timing gate only.
export function TugSceneFocus({s,autoReturn,onComplete}:{s:State;autoReturn:boolean;onComplete:()=>void}){
 return <LeaderboardCeremony board={s.board} round={s.idx+1} arenaScene={s} autoReturn={autoReturn} onComplete={onComplete}/>;
}
