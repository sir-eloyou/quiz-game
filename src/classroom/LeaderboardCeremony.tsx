"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {RankRows} from "./RankRows";
import {BingoLeaderboardFrame,type BingoBoardOptions} from "@/components/BingoSpotlight";
import {ArenaStage} from "./ArenaStage";
import {rankGains} from "@/lib/rankMovement";
import type {Row, State} from "./model";
import {REVEAL_TIMING} from "@/lib/leaderboardCeremony";
import "./leaderboard-ceremony.css";
import "./bingo-results-layout.css";

export function LeaderboardCeremony({board,round,onRise,highlightOnly=false,arenaScene,autoReturn,onComplete,bingo}:{bingo?:BingoBoardOptions;board:Row[];onRise?:()=>void;round:number;highlightOnly?:boolean;arenaScene?:State;autoReturn:boolean;onComplete:()=>void}){
  const [rows]=useState(()=>board.slice());
  const tug=arenaScene?.arena==="tug";
  const paired=!!arenaScene;
  const timing=tug?{before:650,move:1250,settled:800,fade:420}:REVEAL_TIMING;
  const before=rows.slice().sort((a,b)=>b.previous-a.previous);
  const final=rows.slice().sort((a,b)=>b.score-a.score);
  const prior=new Map(before.map((p,i)=>[p.id,i]));
  const [stage,setStage]=useState<"before"|"moving"|"final"|"fading">(highlightOnly?"final":"before");
  const [reduced,setReduced]=useState(false);
  const [limit,setLimit]=useState(9999);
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
  function fade(){if(fading.current||finished.current)return;fading.current=true;clear();setStage("fading");timer.current.push(setTimeout(close,reduced?0:timing.fade));}
  function skip(){if(fading.current||finished.current)return;clear();animations.current.forEach(a=>a.cancel());animations.current=[];setStage("final");}
  useEffect(()=>{
    const d=dialog.current;if(!d)return;
    try{if(!d.open)d.showModal();}catch{close();return;}
    rowRefs.current.forEach((el,id)=>positions.current.set(id,{x:el.offsetLeft,y:el.offsetTop}));
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>{if(media.matches&&!fading.current){clear();animations.current.forEach(a=>a.cancel());setReduced(true);setStage("final");}};
    if(media.matches)update();else if(!highlightOnly){
      timer.current.push(setTimeout(()=>setStage("moving"),timing.before));
      timer.current.push(setTimeout(()=>setStage("final"),timing.before+timing.move));

    }
    media.addEventListener("change",update);
    return()=>{clear();media.removeEventListener("change",update);animations.current.forEach(a=>a.cancel());if(d.open)d.close();};
  },[]);
  useEffect(()=>{if(stage==="final")finalAt.current=performance.now();},[stage]);
  useEffect(()=>{if(stage!=="final"||!autoReturn)return;const t=setTimeout(fade,Math.max(0,timing.settled-(performance.now()-finalAt.current)));return()=>clearTimeout(t);},[stage,autoReturn]);
  useLayoutEffect(()=>{
    if(!grid.current)return;
    if(stage==="before"){
      rowRefs.current.forEach((el,id)=>positions.current.set(id,{x:el.offsetLeft,y:el.offsetTop}));
      return;
    }
    if(stage!=="moving"||reduced||tug)return;
    rowRefs.current.forEach((el,id)=>{
      const old=positions.current.get(id);if(!old)return;
      const dx=old.x-el.offsetLeft,dy=old.y-el.offsetTop;
      if((!dx&&!dy)||typeof el.animate!=="function")return;
      const anim=el.animate([{transform:"translate("+dx+"px,"+dy+"px)"},{transform:"translate(0,0)"}],{duration:timing.move,easing:"cubic-bezier(.45,0,.25,1)"});
      animations.current.push(anim);
    });
    return()=>{animations.current.forEach(a=>a.cancel());animations.current=[];};
  },[stage,reduced]);
  const shown=(stage==="before"?before:final).slice(0,limit);
  function chooseView(n:number){setLimit(n);if(stage==="before"||stage==="moving")skip();}
  const leader=final.reduce<Row|undefined>((best,p)=>((prior.get(p.id)??0)-final.indexOf(p)>(best?(prior.get(best.id)??0)-final.indexOf(best):0)?p:best),undefined);
  const gains=rankGains(final,before,p=>p.previous);
  const sounded=useRef(false);
  useEffect(()=>{
    if(stage==="moving"&&gains.size&&!sounded.current){
      sounded.current=true;
      onRise?.();
    }
  },[stage,gains.size,onRise]);
  const visual=arenaScene&&tug&&stage==="before"?{...arenaScene,board:rows.map(p=>({...p,hits:Math.max(0,(p.hits??0)-(p.last?.correct?1:0)),last:undefined}))}:arenaScene?{...arenaScene,board:rows}:undefined;
  const ranking=<div className="ceremony-scroll" tabIndex={0} aria-label="All players leaderboard"><RankRows rows={shown} previous={prior} gains={gains} compact={paired||(limit===9999&&rows.length>5)} settled focus before={stage==="before"} highlight={stage!=="before"} gridRef={grid} onRowRef={(id,el)=>{if(el)rowRefs.current.set(id,el);else rowRefs.current.delete(id);}}/></div>;
  const controls=<>
      <div className="line rank-heading"><h2 id="ceremony-heading">Leaderboard</h2>{[5,10,9999].map(n=><button key={n} type="button" aria-pressed={limit===n} onClick={()=>chooseView(n)} disabled={stage==="fading"||(tug&&(stage==="before"||stage==="moving"))}>{n===9999?"Everyone":"Top "+n}</button>)}</div>
      {stage!=="before"&&leader&&<div className="rank-signal"><strong aria-hidden="true">↑</strong><div><small>Top climber</small><b>{leader.name} climbed {(prior.get(leader.id)??0)-final.indexOf(leader)} places!</b></div></div>}
  </>;
  return <dialog ref={dialog} className={"desk rank-ceremony rank-focus-only"+(paired?" mode-ceremony paired-arena-ceremony":"")} data-stage={stage} aria-labelledby="ceremony-heading" onCancel={e=>{e.preventDefault();if(stage==="final")fade();else if(stage!=="fading")skip();}}>
    <header><small>ROUND {round}{paired?(tug?" · TUG OF WAR":" · BOSS BATTLE"):""}</small>
      <button className={stage==="final"||stage==="fading"?"ceremony-next":undefined} type="button" disabled={stage==="fading"} onClick={stage==="before"||stage==="moving"?skip:fade}>{stage==="before"||stage==="moving"?"Skip animation":"Return to results"}</button>
    </header>
    {paired&&visual&&<div className="paired-arena-scene"><ArenaStage s={visual} settled={tug&&stage!=="moving"} tugMotion={tug&&stage==="moving"}/></div>}
    <section className="sheet stack rank-standings focus-normal-board" aria-label="Leaderboard">
      {bingo&&stage!=="before"?<BingoLeaderboardFrame options={bingo} controls={controls}>{ranking}</BingoLeaderboardFrame>:<>{controls}{ranking}</>}
    </section>
  </dialog>;
}
