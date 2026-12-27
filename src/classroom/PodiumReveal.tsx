"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {RaceHero} from "@/components/RaceHero";
import {CharacterAvatar} from "@/components/CharacterAvatar";
import type {Row} from "./model";
import {characterModelUrl} from "@/lib/characters";
import {podiumOrder,hasEqualScore} from "@/lib/podiumReveal";
import "./podium-reveal.css";

function Trophy(){return <svg className="podium-trophy" viewBox="0 0 64 64" role="img" aria-label="Champion trophy"><path fill="#ffba38" d="M13 8H4v13c0 10 7 17 19 18v-7C15 31 11 27 11 21v-6h4zm38 0h9v13c0 10-7 17-19 18v-7c8-1 12-5 12-11v-6h-4z"/><path fill="#ffe27a" d="M13 4h38v19c0 11-8 20-15 22v8h12v7H16v-7h12v-8C21 43 13 34 13 23z"/><path fill="#b4751e" d="m32 12 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/></svg>}
function Confetti(){return <div className="podium-confetti" aria-hidden>{Array.from({length:36},(_,i)=><i key={i} style={{left:((i*41)%100)+"%",animationDelay:(i%9)*.09+"s",background:["#63fada","#facb47","#fc6bb7","#a498ff"][i%4]}}/>)}</div>}
const SPOT_STEP=2350, SPOT_DOCK=1800, SPOT_SETTLE=2240;
// Warm only the three final podium assets during the final answer review.
export function prewarmPodium(players:Row[]){
  void import("@/components/Character3D").catch(()=>{});
  void import("@react-three/drei").then(({useGLTF})=>{players.slice(0,3).forEach(p=>useGLTF.preload(characterModelUrl(p.look.characterId)));}).catch(()=>{});
}
export function PodiumReveal({players,animate,onChampion,onStart,onComplete}:{players:Row[];animate:boolean;onChampion:()=>void;onStart:()=>void;onComplete:()=>void}){
  const order=podiumOrder(players.length),count=order.length;
  const [modal,setModal]=useState(animate&&count>0),[revealed,setRevealed]=useState(animate?0:count),[spot,setSpot]=useState<number|null>(null);
  const [dock,setDock]=useState(false),[still,setStill]=useState(false),[replay,setReplay]=useState(0),[size,setSize]=useState(260);
  const timers=useRef<ReturnType<typeof setTimeout>[]>([]),played=useRef(false),ended=useRef(false);
  const callbacks=useRef({onChampion,onStart,onComplete});callbacks.current={onChampion,onStart,onComplete};
  const dialog=useRef<HTMLDialogElement>(null),spotHero=useRef<HTMLDivElement>(null),seats=useRef(new Map<number,HTMLDivElement>());
  const move=useRef<Animation|null>(null);
  function clear(){timers.current.forEach(clearTimeout);timers.current=[];move.current?.cancel();move.current=null;}
  function announceChampion(){if(!played.current&&count>0){played.current=true;callbacks.current.onChampion();}}
  function close(){if(ended.current)return;ended.current=true;clear();setModal(false);setRevealed(count);setSpot(null);setDock(false);if(dialog.current?.open)dialog.current.close();callbacks.current.onComplete();}
  function finishNow(){
    clear();setStill(true);setSpot(null);setDock(false);setRevealed(count);announceChampion();
    timers.current.push(setTimeout(close,1200));
  }
  useEffect(()=>{
    clear();played.current=false;ended.current=false;
    if(!animate||!count){setRevealed(count);setModal(false);ended.current=true;callbacks.current.onComplete();return;}
    const d=dialog.current;if(!d)return;
    try{if(!d.open)d.showModal();}catch{setRevealed(count);setModal(false);ended.current=true;callbacks.current.onComplete();return;}
    callbacks.current.onStart();setModal(true);setRevealed(0);setSpot(null);setDock(false);
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const resize=()=>setSize(Math.round(Math.max(150,Math.min(465,innerWidth*.84,innerHeight*.46))));
    resize();window.addEventListener("resize",resize);
    const reduced=()=>{if(media.matches)finishNow();};
    if(media.matches)finishNow();else{
      setStill(false);
      order.forEach((rank,index)=>{
        const start=200+index*SPOT_STEP;
        timers.current.push(setTimeout(()=>{setSpot(rank);setDock(false);if(rank===0)announceChampion();},start));
        timers.current.push(setTimeout(()=>setDock(true),start+SPOT_DOCK));
        timers.current.push(setTimeout(()=>{setDock(false);setSpot(null);setRevealed(index+1);if(index===count-1)timers.current.push(setTimeout(close,1550));},start+SPOT_SETTLE));
      });
    }
    media.addEventListener("change",reduced);
    return()=>{clear();window.removeEventListener("resize",resize);media.removeEventListener("change",reduced);if(d.open)d.close();};
  },[count,animate,replay]);
  useLayoutEffect(()=>{
    if(!dock||spot===null||still)return;
    const from=spotHero.current,target=seats.current.get(spot);
    if(!from||!target||typeof from.animate!=="function")return;
    const a=from.getBoundingClientRect(),b=target.getBoundingClientRect();
    if(!a.width||!a.height)return;
    const dx=b.left+b.width/2-a.left-a.width/2,dy=b.top+b.height/2-a.top-a.height/2;
    const scale=Math.min(.55,b.width/a.width,b.height/a.height);
    move.current=from.animate([{transform:"translate(0,0) scale(1)"},{transform:"translate("+dx+"px,"+dy+"px) scale("+scale+")"}],{duration:SPOT_SETTLE-SPOT_DOCK-20,easing:"cubic-bezier(.3,.8,.3,1)",fill:"forwards"});
    return()=>{move.current?.cancel();move.current=null;};
  },[dock,spot,still]);
  const complete=revealed>=count,visible=new Set(order.slice(0,revealed)),champion=players[0];
  const displayRank=spot===null?order[Math.max(0,revealed-1)]:spot;
  const heading=!count?"No players finished":spot!==null?spot===0?(hasEqualScore(players,0)?"Joint highest score":"Champion: "+players[spot].name):"Rank "+(spot+1)+": "+players[spot].name:complete?(hasEqualScore(players,0)?"Joint highest score":"Champion: "+champion.name):revealed?"Rank "+(displayRank+1)+": "+players[displayRank].name:"And the champions are…";
  const heroSize=spot===null?size:Math.round(size*(spot===0 ? 1 : spot===1 ? .9 : .8));
  function seatsView(inModal:boolean){
    return <div className={"podium reveal-podium"+(inModal?" modal-podium":"")}>
      {[1,0,2].filter(i=>players[i]).map(i=>{
        const p=players[i],shown=inModal?visible.has(i):true;
        return <div key={p.id} className="reveal-podium-seat" data-visible={shown} data-rank={i+1}>
          <div ref={inModal?el=>{if(el)seats.current.set(i,el);else seats.current.delete(i);}:undefined} className="podium-hero-space">
            {shown?<>{!inModal&&i===0&&<Trophy/>}<RaceHero look={p.look} rank={i} podium size={i?86:108} celebrate={i===0?"Win":i===1?"Cheer":"Dance"}/></>:<span className="podium-placeholder" aria-label={"Rank "+(i+1)+" not revealed"}>?</span>}
          </div>
          <b>{shown?p.name:"Rank "+(i+1)}</b>
          <div className="podium-pedestal" style={{height:inModal?65-i*11:122-i*25}}>#{i+1}{shown&&<><br/>{p.score.toLocaleString()}{hasEqualScore(players,i)&&<small>Equal score</small>}</>}</div>
        </div>
      })}
    </div>;
  }
  return <div className="podium-reveal" data-stage={modal?(spot!==null?"rank-"+(spot+1):complete?"complete":"intro"):"complete"}>
    {animate&&count>0&&<dialog ref={dialog} className="podium-cinema" aria-labelledby="podium-cinema-heading" data-stage={spot!==null?"rank-"+(spot+1):complete?"complete":"intro"} data-docking={dock} onCancel={e=>{e.preventDefault();finishNow();}}>
      <header className="podium-cinema-header"><div><small>FINAL PODIUM · CLASS CHAMPIONS</small><h2 id="podium-cinema-heading" aria-live="polite">{heading}</h2></div><button type="button" onClick={complete?close:finishNow}>{complete?"Return to results":"Skip reveal"}</button></header>
      <div className="podium-spotlight">
        {spot!==null?<div className="spotlight-hero" ref={spotHero} key={spot}>
          {spot===0&&<div className="spotlight-trophy"><Trophy/></div>}
          <CharacterAvatar {...players[spot].look} size={heroSize} clip={spot===0?"Win":spot===1?"Cheer":"Dance"} loop={false} className="spotlight-character"/>
          <b className="spotlight-name">{players[spot].name}</b>
          <span className="spotlight-score">{players[spot].score.toLocaleString()} points</span>
        </div>:complete&&champion?<div className="spotlight-final"><Trophy/><h2>{hasEqualScore(players,0)?"Joint highest score":champion.name+" wins!"}</h2><p>{champion.score.toLocaleString()} points</p></div>:<span className="spotlight-countdown">The final three…</span>}
      </div>
      {seatsView(true)}
      {!still&&(spot===0||complete)&&<Confetti/>}
    </dialog>}
    {!modal&&<><div className="podium-status" aria-live="polite"><span className="podium-kicker">FINAL RESULTS</span><h2>{heading}</h2>{champion&&<p>{champion.score.toLocaleString()} points{hasEqualScore(players,0)?" · Equal highest score; display order retained":""}</p>}</div>{seatsView(false)}{animate&&count>0&&<div className="podium-controls"><button type="button" onClick={()=>setReplay(n=>n+1)}>Replay podium</button></div>}</>}
  </div>;
}
