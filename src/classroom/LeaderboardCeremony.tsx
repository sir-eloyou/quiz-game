"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {CharacterPicture} from "@/components/CharacterPicture";
import type {Row} from "./model";
import {REVEAL_TIMING,REVEAL_DURATION} from "@/lib/leaderboardCeremony";
import "./leaderboard-ceremony.css";

export function LeaderboardCeremony({board,round,onComplete}:{board:Row[];round:number;onComplete:()=>void}){
  const [rows]=useState(()=>board.slice());
  const before=rows.slice().sort((a,b)=>b.previous-a.previous);
  const final=rows.slice().sort((a,b)=>b.score-a.score);
  const prior=new Map(before.map((p,i)=>[p.id,i]));
  const [stage,setStage]=useState<"before"|"moving"|"final">("before");
  const [reduced,setReduced]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const grid=useRef<HTMLDivElement>(null);
  const rowRefs=useRef(new Map<string,HTMLDivElement>());
  const positions=useRef(new Map<string,{x:number;y:number}>());
  const complete=useRef(onComplete);complete.current=onComplete;
  const finished=useRef(false);
  const timer=useRef<ReturnType<typeof setTimeout>[]>([]);
  const animations=useRef<Animation[]>([]);
  function clear(){timer.current.forEach(clearTimeout);timer.current=[];}
  function close(){if(finished.current)return;finished.current=true;clear();animations.current.forEach(a=>a.cancel());complete.current();}
  function skip(){clear();setStage("final");setReduced(true);timer.current.push(setTimeout(close,500));}
  useEffect(()=>{
    const d=dialog.current;if(!d)return;
    try{if(!d.open)d.showModal();}catch{close();return;}
    rowRefs.current.forEach((el,id)=>positions.current.set(id,{x:el.offsetLeft,y:el.offsetTop}));
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>{if(media.matches){clear();animations.current.forEach(a=>a.cancel());setReduced(true);setStage("final");timer.current.push(setTimeout(close,1300));}};
    if(media.matches)update();else{
      timer.current.push(setTimeout(()=>setStage("moving"),REVEAL_TIMING.before));
      timer.current.push(setTimeout(()=>setStage("final"),REVEAL_TIMING.before+REVEAL_TIMING.move));
      timer.current.push(setTimeout(close,REVEAL_DURATION));
    }
    media.addEventListener("change",update);
    return()=>{clear();media.removeEventListener("change",update);animations.current.forEach(a=>a.cancel());if(d.open)d.close();};
  },[]);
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
      const anim=el.animate([{transform:"translate("+dx+"px,"+dy+"px)"},{transform:"translate(0,0)"}],{duration:REVEAL_TIMING.move,easing:"cubic-bezier(.22,.75,.2,1)"});
      animations.current.push(anim);
    });
    return()=>{animations.current.forEach(a=>a.cancel());animations.current=[];};
  },[stage,reduced]);
  const shown=stage==="before"?before:final;
  const leader=final.reduce<Row|undefined>((best,p)=>((prior.get(p.id)??0)-final.indexOf(p)>(best?(prior.get(best.id)??0)-final.indexOf(best):0)?p:best),undefined);
  const max=Math.max(1,...shown.map(p=>stage==="before"?p.previous:p.score));
  return <dialog ref={dialog} className="rank-ceremony" data-stage={stage} aria-labelledby="ceremony-heading" onCancel={e=>{e.preventDefault();skip();}}>
    <header><div><small>ROUND {round} · LIVE LEADERBOARD</small><h2 id="ceremony-heading">{stage==="before"?"Before this round":stage==="moving"?"Ranks are changing…":"Updated standings"}</h2></div>
      <button type="button" onClick={skip}>Skip animation</button><button type="button" onClick={close}>Return to results</button>
    </header>
    <p role="status">{stage==="before"?"Previous confirmed scores":stage==="moving"?"Showing the new ranks and scores":leader?leader.name+" moved up "+((prior.get(leader.id)??0)-final.indexOf(leader))+" places":"Final round ranking"}</p>
    <div className="ceremony-scroll" tabIndex={0} aria-label="All players leaderboard">
      <div className="ceremony-grid" ref={grid}>
        {shown.map((p,i)=>{
          const gain=(prior.get(p.id)??i)-i,score=stage==="before"?p.previous:p.score;
          return <div className="ceremony-row" data-rise={stage!=="before"&&gain>0} key={p.id} ref={el=>{if(el)rowRefs.current.set(p.id,el);else rowRefs.current.delete(p.id);}}>
            <div className="ceremony-meter" style={{width:100*score/max+"%"}}/>
            <strong className="ceremony-rank">#{i+1}</strong><span className="ceremony-avatar" aria-hidden="true"><CharacterPicture {...p.look} className="size-full"/></span>
            <span className="ceremony-name">{p.name}{stage!=="before"&&gain!==0&&<small aria-label={(gain>0?"Up ":"Down ")+Math.abs(gain)+" places"}>{gain>0?"↑":"↓"} {Math.abs(gain)}</small>}</span><b className="ceremony-score">{score.toLocaleString()}</b>
          </div>;
        })}
      </div>
    </div>
  </dialog>;
}
