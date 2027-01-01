"use client";
import {useEffect,useState} from "react";
import {useMusic} from "@/lib/sounds";

// Public matches share the exact existing classroom background loop. Keep the
// music phase stable across lobby, countdown, questions and revealed scores;
// changing rounds must not restart or pile up the same track.
const live=new Set(["setup","lobby","waiting","ready","countdown","open","reveal"]);
export function useFindMatchMusic(enabled:boolean,phase:string|undefined,suspended:boolean,spectator=false,bingo=false){
 const [gesture,setGesture]=useState(false);
 useEffect(()=>{
  function permit(event:Event){if(event.isTrusted)setGesture(true);}
  window.addEventListener("pointerdown",permit,{passive:true});window.addEventListener("keydown",permit);
  return()=>{window.removeEventListener("pointerdown",permit);window.removeEventListener("keydown",permit);};
 },[]);
 const active=!!phase&&live.has(phase)&&!suspended&&(!spectator||phase!=="setup");
 // TV backing is independently opt-in; Bingo uses its own local theme.
 // Off for terminal/paused/recovering states; existing finale owns its own audio.
 useMusic(enabled&&gesture&&active,active?(spectator?"lobby":"question"):"off",0,bingo);
}
