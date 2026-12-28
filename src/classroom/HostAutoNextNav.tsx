"use client";
import {useEffect,useId,useRef,useState} from "react";
import "./host-controls.css";

export function HostAutoNextNav({enabled,delay,disabled,status,onChange,demo=false}:{
 enabled:boolean;delay:number;disabled:boolean;status:string;onChange:(seconds:number)=>void;demo?:boolean;
}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const panelId=useId();
 useEffect(()=>{
  if(!open)return;
  const outside=(ev:PointerEvent)=>{if(ev.target instanceof Node&&!root.current?.contains(ev.target))setOpen(false)};
  const escape=(ev:KeyboardEvent)=>{if(ev.key==="Escape"){ev.preventDefault();setOpen(false);trigger.current?.focus()}};
  document.addEventListener("pointerdown",outside);
  document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)};
 },[open]);
 return <div ref={root} className="host-auto-next" onBlurCapture={e=>{if(e.relatedTarget instanceof Node&&!root.current?.contains(e.relatedTarget))setOpen(false)}}>
  <button ref={trigger} type="button" className="host-auto-next-trigger" aria-expanded={open} aria-controls={panelId} aria-label={"Auto Next Questions · "+(enabled?delay+" seconds":"Manual")} title={"Auto Next Questions · "+(enabled?delay+" seconds":"Manual")} onClick={()=>setOpen(v=>!v)}>
   <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
   <span>Auto Next</span><span className="host-auto-next-badge" data-enabled={enabled}>{enabled?delay+"s":"Manual"}</span>
   <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={open?"m4 10 4-4 4 4":"m4 6 4 4 4-4"}/></svg>
  </button>
  <div id={panelId} hidden={!open} className="host-auto-next-panel auto-next-settings" role="region" aria-label="Auto Next Questions settings">
   <div className="host-auto-next-heading"><strong>Auto Next Questions</strong><button className="host-auto-next-close" type="button" aria-label="Close Auto Next settings" onClick={()=>{setOpen(false);trigger.current?.focus()}}>×</button></div>
   <div className="auto-next-fields" data-enabled={enabled}>
    <div className="auto-next-field"><span>Advance mode</span><button type="button" aria-pressed={enabled} disabled={disabled} onClick={()=>onChange(enabled?0:delay)}>{enabled?"On · Switch to manual":"Off · Enable auto next"}</button></div>
    {enabled&&<label className="auto-next-field"><span>Results display</span><select value={delay} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}>{[5,8,12].map(n=><option key={n} value={n}>{n} seconds</option>)}</select></label>}
   </div>
   <small>{status}</small>
   <small className="host-auto-next-note">{demo?"Demo only · keep this tab visible. No grades are saved.":"Keep this host room open; guests cannot advance."}</small>
  </div>
 </div>
}
