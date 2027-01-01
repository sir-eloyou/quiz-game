"use client";
import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {useMusic,type AudioControls,type MusicPhase} from "@/lib/sounds";

type IconName="auto"|"pause"|"resume"|"more"|"music"|"music-off"|"effects"|"effects-off"|"restart";
function Icon({name}:{name:IconName}){
 const paths:Record<IconName,string>={
  auto:"M3 12a9 9 0 0 1 16-5l2 3M21 4v6h-6M21 12a9 9 0 0 1-16 5l-2-3M3 20v-6h6",
  pause:"M6 5h3v14H6zM15 5h3v14h-3z",resume:"M7 4l13 8-13 8z",
  more:"M5 12h.01M12 12h.01M19 12h.01",
  music:"M9 18V5l11-2v13M9 18c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 1 3 2M20 16c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 1 3 2",
  "music-off":"M9 18V5l11-2v13M9 18c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 1 3 2M20 16c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 1 3 2M3 3l18 18",
  effects:"M4 9h4l5-4v14l-5-4H4zM16 8c2 2 2 6 0 8M19 5c4 4 4 10 0 14",
  "effects-off":"M4 9h4l5-4v14l-5-4H4zM16 9l5 6m0-6-5 6",
  restart:"M4 11a8 8 0 1 1 3 7M4 4v7h7"
 };
 return <svg aria-hidden="true" className="student-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==="more"?4:1.7} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export function StudentDemoToolbar({title,team,auto,paused,showPause,pauseDisabled,showAuto,changeAuto,changePause,restart,audio,phase,urgency,bingo}:{
 title:string;team?:ReactNode;auto:boolean;paused:boolean;showPause:boolean;pauseDisabled:boolean;showAuto:boolean;
 changeAuto:()=>void;changePause:()=>void;restart?:()=>void;audio:AudioControls;phase:MusicPhase;urgency:number;bingo?:boolean;
}){
 const {music,toggleMusic,enabled,toggle}=audio;
 // Exactly one music controller per room, even when the menu is closed.
 useMusic(music,phase,urgency,bingo);
 const [menuOpen,setMenuOpen]=useState(false),id=useId();
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),secondary=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!menuOpen)return;
  const media=matchMedia("(min-width: 600px)");
  const outside=(event:PointerEvent)=>{const target=event.target as Node;if(!trigger.current?.contains(target)&&!secondary.current?.contains(target))setMenuOpen(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();setMenuOpen(false);trigger.current?.focus({preventScroll:true});}};
  const resize=()=>{if(media.matches)setMenuOpen(false);};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);media.addEventListener("change",resize);
  secondary.current?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);media.removeEventListener("change",resize);};
 },[menuOpen]);
 return <div className="student-demo-toolbar" ref={root} onBlur={event=>{if(menuOpen&&event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget as Node))setMenuOpen(false);}}>
  <div className="student-demo-identity"><a href="/demos">← Demos</a><b>{title}</b><span className="student-demo-badge">Student demo · no grades saved</span>{team&&<b className="student-demo-team">{team}</b>}</div>
  <div className="student-demo-tools" role="group" aria-label="Game controls">
   {showAuto&&<button type="button" className="student-demo-tool-primary" aria-label={"Auto Next "+(auto?"on":"off")} aria-pressed={auto} onClick={changeAuto}><Icon name="auto"/><span>Auto · {auto?"On":"Off"}</span></button>}
   {showPause&&<button type="button" className="student-demo-tool-primary" aria-label={paused?"Resume timer":"Pause timer"} disabled={pauseDisabled} onClick={changePause}><Icon name={paused?"resume":"pause"}/><span>{paused?"Resume":"Pause"}</span></button>}
   <button ref={trigger} className="student-demo-tool-more" type="button" aria-label="More game controls" aria-expanded={menuOpen} aria-controls={id} onClick={()=>setMenuOpen(value=>!value)}><Icon name="more"/></button>
   <div className="student-demo-secondary" data-open={menuOpen} id={id} ref={secondary} role="group" aria-label="Audio and restart">
    <span className="student-demo-menu-heading">Game controls</span>
    <button type="button" aria-label={"Music "+(music?"on":"off")} aria-pressed={music} onClick={toggleMusic}><Icon name={music?"music":"music-off"}/><span>Music</span><small>{music?"On":"Off"}</small></button>
    <button type="button" aria-label={"Effects "+(enabled?"on":"off")} aria-pressed={enabled} onClick={toggle}><Icon name={enabled?"effects":"effects-off"}/><span>Effects</span><small>{enabled?"On":"Off"}</small></button>
    {restart&&<button type="button" className="student-demo-restart" aria-label="Restart demo" onClick={()=>{setMenuOpen(false);restart();trigger.current?.focus({preventScroll:true});}}><Icon name="restart"/><span>Restart</span><small>›</small></button>}
   </div>
  </div>
 </div>;
}
