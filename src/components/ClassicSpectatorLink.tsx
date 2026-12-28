"use client";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
import {spectatorUrl} from "@/lib/spectator";
import {SpectatorShare} from "./SpectatorShare";
export function ClassicSpectatorLink({gameId,ended}:{gameId:string;ended:boolean}){
 const [ticket,setTicket]=useState(""),[busy,setBusy]=useState(false),[notice,say]=useState(""),[displayQuestion,setQuestion]=useState(false);
 const cache="quest-classic-tv:"+gameId;
 useEffect(()=>{try{const saved=sessionStorage.getItem(cache);if(saved)setTicket(saved);}catch{}},[cache]);
 async function toggle(forceRevoke=false){
  setBusy(true);say("");
  try{
   const {data,error}=await db().rpc("quest_classic_tv_link",{game_uuid:gameId,enabled:!ticket&&!forceRevoke,display_question:displayQuestion}).abortSignal(AbortSignal.timeout(8000));
   if(error||(!ticket&&!forceRevoke&&!data))throw Error();
   const value=ticket||forceRevoke?"":data;setTicket(value);
   try{if(value)sessionStorage.setItem(cache,value);else sessionStorage.removeItem(cache);}catch{}
   say(ticket||forceRevoke?"Watch link disabled.":"TV link enabled.");
  }catch{say("Could not confirm link change. Try again.");}finally{setBusy(false);}
 }
 return <SpectatorShare anonymous link={ticket?spectatorUrl("classic",ticket,location.origin):""} busy={busy} notice={notice} onToggle={()=>void toggle()} ended={ended} displayQuestion={displayQuestion} onQuestionChange={setQuestion} onRevoke={()=>void toggle(true)}/>
}
