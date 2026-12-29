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

// Focus the actual road, not only the stage header. On narrow/short screens
// the header and camera options can otherwise consume the entire viewport.
export function revealRaceRoad(root:HTMLElement|null){
 if(!root)return;
 const road=root.querySelector<HTMLElement>(".race-window");
 if(!road)return;
 const r=road.getBoundingClientRect(),h=window.innerHeight;
 if(r.top<0||r.bottom>h)road.scrollIntoView({block:"center",behavior:"instant"});
}
// Only visible, painted hero lanes qualify. The SVG is the real local
// fallback when a 3D model has not loaded; no indefinite asset wait.
export function raceRoadVisible(root:HTMLElement|null){
 if(!root)return false;
 const roads=[...root.querySelectorAll<HTMLElement>(".race-window")];
 if(!roads.length)return true; // empty board cannot block results
 return roads.some(road=>{
  const r=road.getBoundingClientRect(),height=Math.min(r.bottom,innerHeight)-Math.max(r.top,0),width=Math.min(r.right,innerWidth)-Math.max(r.left,0);
  if(height<Math.min(60,r.height*.65)||width<Math.min(80,r.width*.5))return false;
  const hero=road.querySelector<HTMLElement>(".runner:not([data-outside=true]) .race-hero");
  if(!hero)return false;
  const b=hero.getBoundingClientRect(),overlap=Math.min(b.right,r.right,innerWidth)-Math.max(b.left,r.left,0);
  return overlap>Math.min(28,b.width*.4)&&!!hero.querySelector("canvas[data-ready],svg");
 });
}
// Reveal uses actual from/to scores. Wait for visible road paint before
// moving, restart the visual lap if it leaves view mid-run, and count hold
// time only while on-screen. Explicit skip remains available at all times.
export function useRaceMotion(key:string,onComplete?:()=>void,active=true,visible?:()=>boolean,hasMovement=true){
 const [state,setState]=useState<{key:string;phase:"waiting"|"moving"|"hold"|"settled"}>({key,phase:"waiting"});
 const callback=useRef(onComplete);callback.current=onComplete;
 const visibleRef=useRef(visible);visibleRef.current=visible;
 useEffect(()=>{
  if(!active){setState({key,phase:"settled"});return}
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches||!hasMovement;
  let raf=0,previous:number|null=null,elapsed=0,cancelled=false,frames=0,moved=false;
  setState({key,phase:"waiting"});
  const frame=(now:number)=>{
   if(cancelled)return;
   if(document.visibilityState!=="visible"||(visibleRef.current&&!visibleRef.current())){
    previous=null;
    // If motion was interrupted, replay from its real previous score when
    // the road becomes visible again. Once settled, pause only the hold.
    if(!moved&&frames!==0){frames=0;elapsed=0;setState({key,phase:"waiting"});}
    raf=requestAnimationFrame(frame);return;
   }
   if(frames<2){frames++;if(frames===2){setState({key,phase:reduced?"hold":"moving"});previous=now;}raf=requestAnimationFrame(frame);return}
   elapsed=raceFrameElapsed(elapsed,previous,now,true);previous=now;
   if(!reduced&&!moved&&elapsed>=RACE_MOVE_MS){moved=true;setState({key,phase:"hold"});}
   if(elapsed>=(reduced?RACE_REDUCED_MS:RACE_MOVE_MS+RACE_READING_MS)){
    setState({key,phase:"settled"});callback.current?.();return;
   }
   raf=requestAnimationFrame(frame);
  };
  const visibility=()=>{previous=null};
  document.addEventListener("visibilitychange",visibility);
  raf=requestAnimationFrame(frame);
  return()=>{cancelled=true;cancelAnimationFrame(raf);document.removeEventListener("visibilitychange",visibility)}
 },[key,active,hasMovement]);
 const phase=state.key===key?state.phase:"waiting";
 return {ready:phase!=="waiting",moving:phase==="moving",phase};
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
export function RaceRoad({look,rank,name,position,focusPosition,view,run,local=false,finish=false,reached=false,readOnly=false}:{
 look:CharacterLook;rank:number;name:string;position:number;focusPosition:number;view:TrackView;run:boolean;local?:boolean;finish?:boolean;reached?:boolean;readOnly?:boolean;
}){
 const camera=followCamera(focusPosition,view),edge=raceEdge(position,camera,view),crossed=finish&&reached&&position>=.9999;
 return <div className={"road race-window"+(local?" local-race-road":"")} aria-label={local?"Hero race track":name+" race lane"} data-view={view} data-position={clamp(position).toFixed(4)} data-camera={camera.toFixed(4)} data-edge={edge} data-finish={finish} data-crossed={crossed} style={{"--world-width":(view==="overview"?100:100/VIEW_SPAN)+"%","--camera-shift":(-100*camera)+"%","--scenery-shift":(-220*camera)+"px","--to":100*clamp(position)+"%"} as CSSProperties}>
   <div className="race-scenery" aria-hidden="true"/>
   <div className="race-world">
    <div className="race-course">
     <span className="race-start-mark" aria-hidden="true"/><span className="race-checkpoint" style={{left:"25%"}}/><span className="race-checkpoint" style={{left:"50%"}}/><span className="race-checkpoint" style={{left:"75%"}}/><span className="race-finish-mark" aria-hidden="true"/>{finish&&<span className="race-finish-sign" aria-hidden="true">FINISH</span>}
     <div className="race-trail" aria-hidden="true"/>
     <div className="runner race-follow-runner" data-outside={edge!==""}><RaceHero size={80} rank={rank} look={look} celebrate={run?"Run":"Idle"} interactive={!readOnly}/></div>
    </div>
   </div>
   {edge&&<span className={"race-edge "+edge}>{edge==="behind"?"← Behind camera":"Ahead of camera →"}</span>}
 </div>
}
