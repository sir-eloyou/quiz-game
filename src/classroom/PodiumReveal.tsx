"use client";
import {useEffect,useRef,useState} from "react";
import {RaceHero} from "@/components/RaceHero";
import type {Row} from "./model";
import {PODIUM_STEP_MS,podiumOrder,hasEqualScore} from "@/lib/podiumReveal";
import "./podium-reveal.css";
export function PodiumReveal({players,animate,onChampion,onStart,onComplete}:{players:Row[];animate:boolean;onChampion:()=>void;onStart:()=>void;onComplete:()=>void}){
  const order=podiumOrder(players.length),count=order.length;
  const [revealed,setRevealed]=useState(animate?0:count);
  const [replay,setReplay]=useState(0);
  const timers=useRef<ReturnType<typeof setTimeout>[]>([]);
  const played=useRef(false);
  const callbacks=useRef({onChampion,onStart,onComplete});
  callbacks.current={onChampion,onStart,onComplete};
  function clear(){timers.current.forEach(clearTimeout);timers.current=[];}
  function finish(){
    clear();setRevealed(count);
    if(!played.current){played.current=true;if(animate&&count>0)callbacks.current.onChampion();callbacks.current.onComplete();}
  }
  useEffect(()=>{
    clear();played.current=false;
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    if(!animate||media.matches||!count){setRevealed(count);played.current=true;callbacks.current.onComplete();return;}
    callbacks.current.onStart();setRevealed(0);
    order.forEach((_,index)=>{
      timers.current.push(setTimeout(()=>{if(index+1===count)finish();else setRevealed(index+1);},450+index*PODIUM_STEP_MS));
    });
    const reduce=()=>{if(media.matches){clear();setRevealed(count);played.current=true;callbacks.current.onComplete();}};
    media.addEventListener("change",reduce);
    return()=>{clear();media.removeEventListener("change",reduce);};
  },[count,animate,replay]);
  const complete=revealed>=count;
  const current=order[Math.max(0,revealed-1)];
  const champion=complete&&players[0];
  const visible=new Set(order.slice(0,revealed));
  return <div className="podium-reveal" data-stage={complete?"complete":revealed===0?"intro":"rank-"+(current+1)}>
    <div className="podium-status" aria-live="polite">
      <span className="podium-kicker">{complete?"FINAL RESULTS":"PODIUM REVEAL"}</span>
      <h2>{!count?"No players finished":champion?(hasEqualScore(players,0)?"Joint highest score":"Champion: "+champion.name):revealed?("Rank "+(current+1)+": "+players[current].name):"And the champions are…"}</h2>
      {champion&&<p>{champion.score.toLocaleString()} points{hasEqualScore(players,0)?" · Equal highest score; display order retained":""}</p>}
    </div>
    <div className="podium reveal-podium" key={replay}>
      {[1,0,2].filter(i=>players[i]).map(i=>{
        const p=players[i],shown=visible.has(i);
        return <div key={p.id} className="reveal-podium-seat" data-visible={shown} data-rank={i+1}>
          <div className="podium-hero-space">
            {shown?<><RaceHero look={p.look} rank={i} podium size={i?86:108} celebrate={i===0?"Win":i===1?"Cheer":"Dance"}/>{i===0&&<svg className="podium-trophy" viewBox="0 0 36 36" role="img" aria-label="Champion trophy"><path fill="#ffda53" d="M10 4h16v6h7v5c0 6-4 10-10 11l-1 3h6v4H8v-4h6l-1-3C7 25 3 21 3 15v-5h7zm0 10H7v1c0 4 2 6 5 7zm16 0-2 8c3-1 5-3 5-7v-1z"/></svg>}</>:<span className="podium-placeholder" aria-label={"Rank "+(i+1)+" not revealed"}>?</span>}
          </div>
          <b>{shown?p.name:"Rank "+(i+1)}</b>
          <div className="podium-pedestal" style={{height:122-i*25}}>#{i+1}{shown&&<><br/>{p.score.toLocaleString()}{hasEqualScore(players,i)&&<small>Equal score</small>}</>}</div>
        </div>
      })}
    </div>
    {complete&&count>0&&animate&&<div className="podium-confetti" key={"confetti-"+replay} aria-hidden>{Array.from({length:36},(_,i)=><i key={i} style={{left:((i*41)%100)+"%",animationDelay:(i%9)*.09+"s",background:["#63fada","#facb47","#fc6bb7","#a498ff"][i%4]}}/>)}</div>}
    {animate&&count>0&&<div className="podium-controls"><button type="button" onClick={()=>complete?setReplay(n=>n+1):finish()}>{complete?"Replay podium":"Skip reveal"}</button></div>}
  </div>;
}
