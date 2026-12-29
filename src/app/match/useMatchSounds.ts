"use client";
import {useEffect,useRef} from "react";
import {matchSoundPlan,type MatchSoundFrame} from "@/lib/matchSoundPlan";
import type {SoundName,PlaybackStatus} from "@/lib/sounds";
// One cue per *observed* server transition; on reconnect reset the history.
// The caller's audio hook independently enforces mute, visibility and gesture.
export function useMatchSounds(frame:MatchSoundFrame|undefined,spectator:boolean,play:(name:SoundName)=>Promise<PlaybackStatus>,reset=false,enabled=true){
 const prior=useRef<MatchSoundFrame|undefined>(undefined);
 const pending=useRef(new Set<number>());
 const playRef=useRef(play);playRef.current=play;
 const clear=()=>{for(const id of pending.current)window.clearTimeout(id);pending.current.clear()};
 useEffect(()=>{
  if(reset||!frame){prior.current=undefined;clear();return}
  const before=prior.current;prior.current=frame;
  if(!enabled){clear();return}
  if(before&&(before.phase!==frame.phase||before.round!==frame.round))clear();
  for(const cue of matchSoundPlan(before,frame,spectator)){
    if(cue.delay){const id=window.setTimeout(()=>{pending.current.delete(id);void playRef.current(cue.name)},cue.delay);pending.current.add(id)}
    else void playRef.current(cue.name);
  }
 },[frame,spectator,reset,enabled]);
 useEffect(()=>()=>{clear();prior.current=undefined},[]);
}
