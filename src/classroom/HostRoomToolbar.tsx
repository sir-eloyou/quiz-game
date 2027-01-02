"use client";
import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {SoundToggle} from "@/components/SoundToggle";
import type {AudioControls,MusicPhase} from "@/lib/sounds";
import "./host-room-toolbar.css";

type Props={
 title:string;homeHref:string;homeLabel:string;
 autoNext?:ReactNode;demoTv?:ReactNode;fullscreenLabel:string;toggleFullscreen:()=>void;
 cinematic?:boolean;toggleCinematic:()=>void;restart?:()=>void;
 audio:AudioControls;phase:MusicPhase;urgency:number;bingo?:boolean;fullscreenNote?:string;
};
function Icon({name}:{name:"more"|"view"}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={name==="more"?3.5:1.8} strokeLinecap="round" strokeLinejoin="round"><path d={name==="more"?"M5 12h.01M12 12h.01M19 12h.01":"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"}/></svg>;
}

/** Only hosts see these controls. The audio controller stays mounted when the menu is hidden. */
export function HostRoomToolbar({title,homeHref,homeLabel,autoNext,demoTv,fullscreenLabel,toggleFullscreen,cinematic,toggleCinematic,restart,audio,phase,urgency,bingo,fullscreenNote}:Props){
 const [open,setOpen]=useState(false),id=useId();
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),secondary=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!open)return;
  const media=matchMedia("(min-width: 1080px)");
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!trigger.current?.contains(e.target)&&!secondary.current?.contains(e.target))setOpen(false)};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();setOpen(false);trigger.current?.focus({preventScroll:true})}};
  const resize=()=>{if(media.matches)setOpen(false)};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);media.addEventListener("change",resize);
  secondary.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({preventScroll:true});
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);media.removeEventListener("change",resize)};
 },[open]);
 return <div className="room-header host-room-toolbar" ref={root} onBlur={e=>{if(open&&e.relatedTarget instanceof Node&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
  <div className="host-room-identity">
   <a href={homeHref} aria-label={"Back to "+homeLabel} title={"Back to "+homeLabel}><span aria-hidden="true">←</span><span className="host-room-back-label" aria-hidden="true">{homeLabel}</span></a><b title={title}>{title}</b>
  </div>
  <div className="host-room-tools" role="group" aria-label="Host game controls">
   {autoNext}
   {demoTv}
   <button type="button" className="host-room-fullscreen" aria-label={fullscreenLabel} title={fullscreenLabel} onClick={toggleFullscreen}><Icon name="view"/><span>{fullscreenLabel}</span></button>
   <button ref={trigger} type="button" className="host-room-more" aria-label="More host controls" title="More host controls" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><Icon name="more"/></button>
   <div ref={secondary} id={id} className="host-room-secondary" data-open={open} role="group" aria-label="Display, audio and demo controls">
    <strong className="host-room-menu-heading">Host controls</strong>
    {typeof cinematic==="boolean"&&<button type="button" className="host-room-focus" aria-label={"Automatic round focus "+(cinematic?"on":"off")} aria-pressed={cinematic} onClick={toggleCinematic}><span>Round focus</span><small>{cinematic?"On":"Off"}</small></button>}
    <SoundToggle audio={audio} phase={phase} urgency={urgency} bingo={bingo}/>
    {restart&&<button type="button" className="host-room-restart" onClick={()=>{setOpen(false);restart();trigger.current?.focus({preventScroll:true})}}>Restart demo</button>}
   </div>
  </div>
  {fullscreenNote&&<span role="status" className="fullscreen-note">{fullscreenNote}</span>}
 </div>;
}
