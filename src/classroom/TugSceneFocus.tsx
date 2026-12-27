"use client";
import {useEffect,useRef,useState} from "react";
import {ArenaStage} from "./ArenaStage";
import type {State} from "./model";
import "./leaderboard-ceremony.css";
// Show the real rope scene. The only prior value is the confirmed hit
// total minus that player's correct response in this round.
export function TugSceneFocus({s,autoReturn,onComplete}:{s:State;autoReturn:boolean;onComplete:()=>void}){
 const [stage,setStage]=useState<"before"|"moving"|"final"|"fading">("before");
 const dialog=useRef<HTMLDialogElement>(null),done=useRef(false),timer=useRef<ReturnType<typeof setTimeout>[]>([]),reduced=useRef(false);
 const complete=useRef(onComplete);complete.current=onComplete;
 const clear=()=>{timer.current.forEach(clearTimeout);timer.current=[]};
 function close(){if(done.current)return;done.current=true;clear();complete.current()}
 function skip(){if(done.current||stage==="fading")return;clear();setStage("final")}
 function fade(){if(done.current||stage==="fading")return;clear();setStage("fading");timer.current.push(setTimeout(close,reduced.current?0:420))}
 useEffect(()=>{
  const d=dialog.current;if(!d)return;
  try{if(!d.open)d.showModal()}catch{close();return}
  const media=matchMedia("(prefers-reduced-motion: reduce)");
  const sync=()=>{reduced.current=media.matches;if(media.matches){clear();setStage("final")}};
  if(media.matches)sync();else{timer.current.push(setTimeout(()=>setStage("moving"),650));timer.current.push(setTimeout(()=>setStage("final"),1900))}
  media.addEventListener("change",sync);
  return()=>{clear();media.removeEventListener("change",sync);if(d.open)d.close()};
 },[]);
 useEffect(()=>{if(stage!=="final"||!autoReturn)return;const t=setTimeout(fade,800);return()=>clearTimeout(t)},[stage,autoReturn]);
 const visual=stage==="before"?{...s,board:s.board.map(p=>({...p,hits:Math.max(0,(p.hits??0)-(p.last?.correct?1:0)),last:undefined}))}:s;
 return <dialog ref={dialog} className="desk rank-ceremony mode-ceremony" data-stage={stage} aria-labelledby="tug-focus-heading" onCancel={e=>{e.preventDefault();if(stage==="before"||stage==="moving")skip();else fade()}}>
  <header><div><small>ROUND {s.idx+1} · TUG OF WAR</small><h2 id="tug-focus-heading">{stage==="before"?"Before this pull":stage==="moving"?"Teams pull with confirmed hits":"Round pull results"}</h2></div>
   <button type="button" className={stage==="final"||stage==="fading"?"ceremony-next":undefined} disabled={stage==="fading"} onClick={stage==="before"||stage==="moving"?skip:fade}>{stage==="before"||stage==="moving"?"Skip animation":"Return to results"}</button>
  </header>
  <div className="scene-focus-area"><ArenaStage s={visual}/></div>
  <p role="status">Actual team hit totals and average hits per player. {stage==="final"?"Review the full leaderboard before continuing.":""}</p>
 </dialog>
}
