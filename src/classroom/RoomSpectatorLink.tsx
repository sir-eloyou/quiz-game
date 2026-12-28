"use client";
import { useEffect, useRef, useState } from "react";
import { db, type State } from "./model";
import { SpectatorShare } from "@/components/SpectatorShare";
import { demoChannel, spectatorUrl, stateForDemo } from "@/lib/spectator";

export function RoomSpectatorLink({code,demo,state}:{code:string;demo:boolean;state:State}){
  const [ticket,setTicket]=useState(""),[busy,setBusy]=useState(false),[notice,say]=useState(""),[displayQuestion,setQuestion]=useState(false);
  const channel=useRef<BroadcastChannel|null>(null),feed=useRef(state);
  feed.current=state;
  const cache="quest-room-tv:"+ (demo?"demo":code);
  useEffect(()=>{try{const saved=sessionStorage.getItem(cache);if(saved)setTicket(saved);}catch{};},[cache]);
  function keep(value:string){setTicket(value);try{if(value)sessionStorage.setItem(cache,value);else sessionStorage.removeItem(cache);}catch{}}
  // A local demo deliberately stays on this browser; no backend or network.
  useEffect(()=>{
    if(!demo||!ticket)return;
    const bus=new BroadcastChannel(demoChannel(ticket));channel.current=bus;
    const send=()=>bus.postMessage({type:"feed",feed:stateForDemo(feed.current,displayQuestion)});
    bus.onmessage=e=>{if(e.data?.type==="request")send()};
    send();
    const timer=setInterval(send,600);
    return()=>{clearInterval(timer);bus.postMessage({type:"closed"});bus.close();channel.current=null};
  },[demo,ticket,displayQuestion]);
  async function toggle(forceRevoke=false){
    say("");
    if(demo){
      if(!("BroadcastChannel" in window)){say("This browser does not support a separate demo display.");return;}
      if(ticket){channel.current?.postMessage({type:"revoked"});keep("");say("Demo display closed.");}
      else keep(crypto.randomUUID());
      return;
    }
    setBusy(true);
    try{
      const {data,error}=await db().rpc("quest_room_tv_link",{room_code:code,enabled:!ticket&&!forceRevoke,display_question:displayQuestion}).abortSignal(AbortSignal.timeout(8000));
      if(error||(!ticket&&!forceRevoke&&!data))throw Error();
      keep(ticket||forceRevoke?"":data);
      say(ticket||forceRevoke?"Watch link disabled.":"TV link enabled.");
    }catch{say("Could not confirm link change. Try again.");}
    finally{setBusy(false);}
  }
  return <SpectatorShare local={demo} anonymous={!demo} link={ticket?spectatorUrl(demo?"demo":"room",ticket,location.origin):""} busy={busy} notice={notice} onToggle={()=>void toggle()} ended={!demo&&state.phase==="finished"} displayQuestion={displayQuestion} onQuestionChange={setQuestion} onRevoke={!demo?()=>void toggle(true):undefined}/>;
}
