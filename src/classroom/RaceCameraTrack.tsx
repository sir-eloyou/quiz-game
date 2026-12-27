"use client";
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {RaceHero} from "@/components/RaceHero";
import type {CharacterLook} from "@/lib/characters";
import {clamp,followCamera,raceEdge,VIEW_SPAN,type TrackView} from "@/lib/race-camera";
import "./race-camera.css";
import {raceFrameElapsed,RACE_MOVE_MS,RACE_READING_MS,RACE_REDUCED_MS} from "@/lib/racePresentation";

let viewPreference:TrackView="follow";
export function useRaceCameraView(){
 const [view,setView]=useState<TrackView>("follow");
 useEffect(()=>setView(viewPreference),[]);
 function change(next:TrackView){viewPreference=next;setView(next)}
 return [view,change] as const;
}

// Reveal has the actual from/to scores; no perpetual simulated travel.
export function useRaceMotion(key:string,onComplete?:()=>void,active=true){
 const [readyKey,setReadyKey]=useState<string|null>(null);
 const [movingKey,setMovingKey]=useState<string|null>(null);
 const callback=useRef(onComplete);callback.current=onComplete;
 useEffect(()=>{
  // Explicit return-to-results settles the track immediately. No callback
  // from an obsolete phase/replay may advance or dismiss a newer lap.
  if(!active){setReadyKey(key);setMovingKey(null);return}
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf=0,previous:number|null=null,elapsed=0,cancelled=false,frames=0,stopped=false;
  const frame=(now:number)=>{
   if(cancelled)return;
   if(document.visibilityState!=="visible"){previous=null;raf=requestAnimationFrame(frame);return}
   // Wait for two visible animation frames so the old position/track is
   // painted before setting the destination. Delayed mount cannot eat the lap.
   if(frames<2){frames++;if(frames===2){setReadyKey(key);setMovingKey(reduced?null:key);previous=now;}raf=requestAnimationFrame(frame);return}
   elapsed=raceFrameElapsed(elapsed,previous,now,true);previous=now;
   if(!reduced&&!stopped&&elapsed>=RACE_MOVE_MS){stopped=true;setMovingKey(null)}
   if(elapsed>=(reduced?RACE_REDUCED_MS:RACE_MOVE_MS+RACE_READING_MS)){
    setMovingKey(null);callback.current?.();return
   }
   raf=requestAnimationFrame(frame)
  };
  const visibility=()=>{previous=null};
  document.addEventListener("visibilitychange",visibility);
  raf=requestAnimationFrame(frame);
  return()=>{cancelled=true;cancelAnimationFrame(raf);document.removeEventListener("visibilitychange",visibility)}
 },[key,active]);
 return {ready:readyKey===key,moving:movingKey===key};
}
export function RaceCameraControls({view,change,focusName,focusPosition,leaderPosition,children}:{
 view:TrackView;change:(v:TrackView)=>void;focusName:string;focusPosition:number;leaderPosition:number;children?:React.ReactNode;
}){
 return <div className="race-camera-controls">
  <div className="race-view-row"><div className="race-view-buttons" role="group" aria-label="Race camera"><button type="button" aria-pressed={view==="follow"} onClick={()=>change("follow")}>Follow track</button><button type="button" aria-pressed={view==="overview"} onClick={()=>change("overview")}>Overview</button></div>{children}</div>
  <div className="race-map-label"><span>{view==="follow"?`Following ${focusName}`:"Full course overview"}</span><small>Start · score progress · finish</small></div>
  <div className="race-map" role="img" aria-label={`Course overview; camera following ${focusName}. Positions reflect game progress.`} style={{"--focus":100*clamp(focusPosition)+"%","--leader":100*clamp(leaderPosition)+"%","--window":100*followCamera(focusPosition,view)+"%","--span":100*(view==="follow"?VIEW_SPAN:1)+"%"} as CSSProperties}><span className="race-map-window"/><span className="race-map-leader"/><span className="race-map-focus"/><span className="race-map-finish"/></div>
 </div>;
}
export function RaceRoad({look,rank,name,position,focusPosition,view,run,local=false,finish=false,reached=false}:{
 look:CharacterLook;rank:number;name:string;position:number;focusPosition:number;view:TrackView;run:boolean;local?:boolean;finish?:boolean;reached?:boolean;
}){
 const camera=followCamera(focusPosition,view),edge=raceEdge(position,camera,view),crossed=finish&&reached&&position>=.9999;
 return <div className={"road race-window"+(local?" local-race-road":"")} aria-label={local?"Hero race track":name+" race lane"} data-view={view} data-position={clamp(position).toFixed(4)} data-camera={camera.toFixed(4)} data-edge={edge} data-finish={finish} data-crossed={crossed} style={{"--world-width":(view==="overview"?100:100/VIEW_SPAN)+"%","--camera-shift":(-100*camera)+"%","--scenery-shift":(-220*camera)+"px","--to":100*clamp(position)+"%"} as CSSProperties}>
   <div className="race-scenery" aria-hidden="true"/>
   <div className="race-world">
    <div className="race-course">
     <span className="race-start-mark" aria-hidden="true"/><span className="race-checkpoint" style={{left:"25%"}}/><span className="race-checkpoint" style={{left:"50%"}}/><span className="race-checkpoint" style={{left:"75%"}}/><span className="race-finish-mark" aria-hidden="true"/>{finish&&<span className="race-finish-sign" aria-hidden="true">FINISH</span>}
     <div className="race-trail" aria-hidden="true"/>
     <div className="runner race-follow-runner" data-outside={edge!==""}><RaceHero size={80} rank={rank} look={look} celebrate={run?"Run":"Idle"}/></div>
    </div>
   </div>
   {edge&&<span className={"race-edge "+edge}>{edge==="behind"?"← Behind camera":"Ahead of camera →"}</span>}
 </div>
}
