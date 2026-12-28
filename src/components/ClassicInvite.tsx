"use client";
import {useState} from "react";
export function ClassicInvite({code}:{code:string}){
 const [message,say]=useState("");
 async function copyPin(link:boolean){try{await navigator.clipboard.writeText(link?location.origin+"/join?code="+encodeURIComponent(code):code);say(link?"Invite link copied!":"Game PIN copied!");}catch{say("Copy the PIN manually, or share the join page.");}}
 return <div className="mt-4 flex flex-wrap justify-center gap-2">
   <button type="button" className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-sun-400" onClick={()=>void copyPin(false)}>⧉ Copy live game PIN</button>
   <button type="button" className="rounded-xl bg-sun-400 px-4 py-3 text-sm font-bold text-stage-950 focus-visible:outline-2 focus-visible:outline-white" onClick={()=>void copyPin(true)}>↗ Copy invite link</button>
   <span className="basis-full text-sm text-emerald-200" role="status">{message}</span>
 </div>
}
