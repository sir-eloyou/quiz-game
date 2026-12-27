"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {RankRows} from "./RankRows";
import {rankGains} from "@/lib/rankMovement";
import type {Row} from "./model";
import {REVEAL_TIMING} from "@/lib/leaderboardCeremony";
import "./leaderboard-ceremony.css";

export function LeaderboardCeremony({board,round,highlightOnly=false,autoReturn,onComplete}:{board:Row[];round:number;highlightOnly?:boolean;autoReturn:boolean;onComplete:()=>void}){
  const [rows]=useState(()=>board.slice());
  const before=rows.slice().sort((a,b)=>b.previous-a.previous);
  const final=rows.slice().sort((a,b)=>b.score-a.score);
  const prior=new Map(before.map((p,i)=>[p.id,i]));
  const [stage,setStage]=useState<"before"|"moving"|"final"|"fading">(highlightOnly?"final":"before");
  const [reduced,setReduced]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const grid=useRef<HTMLDivElement>(null);
  const rowRefs=useRef(new Map<string,HTMLDivElement>());
  const positions=useRef(new Map<string,{x:number;y:number}>());
  const complete=useRef(onComplete);complete.current=onComplete;
  const finished=useRef(false),fading=useRef(false),finalAt=useRef(0);
  const timer=useRef<ReturnType<typeof setTimeout>[]>([]);
  const animations=useRef<Animation[]>([]);
  function clear(){timer.current.forEach(clearTimeout);timer.current=[];}
  function close(){if(finished.current)return;finished.current=true;clear();animations.current.forEach(a=>a.cancel());complete.current();}
  function fade(){if(fading.current||finished.current)return;fading.current=true;clear();setStage("fading");timer.current.push(setTimeout(close,reduced?0:REVEAL_TIMING.fade));}
  function skip(){if(fading.current||finished.current)return;clear();animations.current.forEach(a=>a.cancel());animations.current=[];setStage("final");}
  useEffect(()=>{
    const d=dialog.current;if(!d)return;
    try{if(!d.open)d.showModal();}catch{close();return;}
    rowRefs.current.forEach((el,id)=>positions.current.set(id,{x:el.offsetLeft,y:el.offsetTop}));
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>{if(media.matches&&!fading.current){clear();animations.current.forEach(a=>a.cancel());setReduced(true);setStage("final");}};
    if(media.matches)update();else if(!highlightOnly){
      timer.current.push(setTimeout(()=>setStage("moving"),REVEAL_TIMING.before));
      timer.current.push(setTimeout(()=>setStage("final"),REVEAL_TIMING.before+REVEAL_TIMING.move));

    }
    media.addEventListener("change",update);
    return()=>{clear();media.removeEventListener("change",update);animations.current.forEach(a=>a.cancel());if(d.open)d.close();};
  },[]);
  useEffect(()=>{if(stage==="final")finalAt.current=performance.now();},[stage]);
  useEffect(()=>{if(stage!=="final"||!autoReturn)return;const t=setTimeout(fade,Math.max(0,REVEAL_TIMING.settled-(performance.now()-finalAt.current)));return()=>clearTimeout(t);},[stage,autoReturn]);
  useLayoutEffect(()=>{
    if(!grid.current)return;
    if(stage==="before"){
      rowRefs.current.forEach((el,id)=>positions.current.set(id,{x:el.offsetLeft,y:el.offsetTop}));
      return;
    }
    if(stage!=="moving"||reduced)return;
    rowRefs.current.forEach((el,id)=>{
      const old=positions.current.get(id);if(!old)return;
      const dx=old.x-el.offsetLeft,dy=old.y-el.offsetTop;
      if((!dx&&!dy)||typeof el.animate!=="function")return;
      const anim=el.animate([{transform:"translate("+dx+"px,"+dy+"px)"},{transform:"translate(0,0)"}],{duration:REVEAL_TIMING.move,easing:"cubic-bezier(.45,0,.25,1)"});
      animations.current.push(anim);
    });
    return()=>{animations.current.forEach(a=>a.cancel());animations.current=[];};
  },[stage,reduced]);
  const shown=stage==="before"?before:final;
  const leader=final.reduce<Row|undefined>((best,p)=>((prior.get(p.id)??0)-final.indexOf(p)>(best?(prior.get(best.id)??0)-final.indexOf(best):0)?p:best),undefined);
  const gains=rankGains(final,before,p=>p.previous);
  return <dialog ref={dialog} className="desk rank-ceremony" data-stage={stage} aria-labelledby="ceremony-heading" onCancel={e=>{e.preventDefault();if(stage==="final")fade();else if(stage!=="fading")skip();}}>
    <header><div><small>ROUND {round} · {highlightOnly?"BOSS BATTLE STANDINGS":"LIVE LEADERBOARD"}</small><h2 id="ceremony-heading">{stage==="before"?"Before this round":stage==="moving"?"Ranks are changing…":"Updated standings"}</h2></div>
      <button className={stage==="final"||stage==="fading"?"ceremony-next":undefined} type="button" disabled={stage==="fading"} onClick={stage==="before"||stage==="moving"?skip:fade}>{stage==="before"||stage==="moving"?"Skip animation":"Return to results"}</button>
    </header>
    <p role="status">{stage==="before"?"Previous confirmed scores":stage==="moving"?"Showing the new ranks and scores":leader?leader.name+" moved up "+((prior.get(leader.id)??0)-final.indexOf(leader))+" places":"Final round ranking"}{stage==="final"&&autoReturn?" · Returning to review; next question waits for reading time":""}</p>
    <section className="sheet stack rank-standings focus-normal-board" aria-label="Leaderboard">
      <div className="line rank-heading"><h2>Leaderboard</h2><span className="rank-overview-label">Everyone · {shown.length} players</span></div>
      {stage!=="before"&&leader&&<div className="rank-signal"><strong aria-hidden="true">↑</strong><div><small>Top climber</small><b>{leader.name} climbed {(prior.get(leader.id)??0)-final.indexOf(leader)} places!</b></div></div>}
      <div className="ceremony-scroll" tabIndex={0} aria-label="All players leaderboard">
        <RankRows rows={shown} previous={prior} gains={gains} compact={shown.length>5} settled focus before={stage==="before"} highlight={stage!=="before"} gridRef={grid} onRowRef={(id,el)=>{if(el)rowRefs.current.set(id,el);else rowRefs.current.delete(id);}}/>
      </div>
    </section>
  </dialog>;
}
