"use client";
import { useState } from "react";
import { db } from "@/classroom/model";
import { SpectatorShare } from "@/components/SpectatorShare";
import { spectatorUrl } from "@/lib/spectator";
export default function TVLink({ token }: { token: string }) {
  const [link,setLink]=useState(""),[busy,setBusy]=useState(false),[message,say]=useState(""),[displayQuestion,setQuestion]=useState(false);
  async function change(forceRevoke=false) {
    const enabled=!link&&!forceRevoke;
    setBusy(true);say("");
    try {
      const {data,error}=await db().rpc("quest_tv_link",{player_token:token,enabled,display_question:displayQuestion}).abortSignal(AbortSignal.timeout(8000));
      if(error||(enabled&&!data))throw Error();
      setLink(enabled?spectatorUrl("duel",data,location.origin):"");
      say(enabled?"TV link enabled.":"Watch link disabled.");
    }catch{say("Could not confirm the change. Try again.");}
    finally{setBusy(false);}
  }
  return <SpectatorShare link={link} busy={busy} notice={message} onToggle={()=>void change()} displayQuestion={displayQuestion} onQuestionChange={setQuestion} onRevoke={()=>void change(true)}/>;
}
