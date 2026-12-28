"use client";
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {RaceHero} from "@/components/RaceHero";
import {CharacterAvatar} from "@/components/CharacterAvatar";
import type {Row} from "./model";
import {characterModelUrl} from "@/lib/characters";
import {podiumOrder,hasEqualScore} from "@/lib/podiumReveal";
import {useMusic,type PlaybackStatus,type useQuizSounds} from "@/lib/sounds";
import {StadiumBackdrop} from "./StadiumBackdrop";
import "./podium-reveal.css";

function Trophy(){return <svg className="podium-trophy" viewBox="0 0 64 64" role="img" aria-label="Champion trophy"><path fill="#ffba38" d="M13 8H4v13c0 10 7 17 19 18v-7C15 31 11 27 11 21v-6h4zm38 0h9v13c0 10-7 17-19 18v-7c8-1 12-5 12-11v-6h-4z"/><path fill="#ffe27a" d="M13 4h38v19c0 11-8 20-15 22v8h12v7H16v-7h12v-8C21 43 13 34 13 23z"/><path fill="#b4751e" d="m32 12 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/></svg>}
function Confetti(){return <div className="podium-confetti" aria-hidden>{Array.from({length:36},(_,i)=><i key={i} style={{left:((i*41)%100)+"%",animationDelay:(i%9)*.09+"s",background:["#63fada","#facb47","#fc6bb7","#a498ff"][i%4]}}/>)}</div>}
const REVEAL_STEP=2200,SPOTLIGHT_LEAD=1200;
// Warm only the three final podium assets during the final answer review.
export function prewarmPodium(players:Row[]){
  void import("@/components/Character3D").catch(()=>{});
  void import("@react-three/drei").then(({useGLTF})=>{players.slice(0,3).forEach(p=>useGLTF.preload(characterModelUrl(p.look.characterId)));}).catch(()=>{});
}
export function PodiumReveal({players,animate,audio,onStart,onComplete,personalWinnerId}:{players:Row[];animate:boolean;personalWinnerId?:string;audio:ReturnType<typeof useQuizSounds>;onStart:()=>void;onComplete:()=>void}){
  const order=podiumOrder(players.length),count=order.length;
  const [modal,setModal]=useState(animate&&count>0),[revealed,setRevealed]=useState(animate?0:count);
  const [active,setActive]=useState<number|null>(null),[lighting,setLighting]=useState<number|null>(null),[still,setStill]=useState(false),[replay,setReplay]=useState(0),[size,setSize]=useState(120),[trophySize,setTrophySize]=useState(48);
  const [soundStatus,setSoundStatus]=useState<PlaybackStatus|"idle"|"pending">("idle");
  const {enabled:effectsEnabled,toggle:onToggleEffects,music,toggleMusic,play}=audio;
  useMusic(music,modal&&revealed>=count?"victory":"off");
  const soundRun=useRef(0);
  const timers=useRef<ReturnType<typeof setTimeout>[]>([]),played=useRef(false),ended=useRef(false);
  const callbacks=useRef({onStart,onComplete});callbacks.current={onStart,onComplete};
  const dialog=useRef<HTMLDialogElement>(null);
  function clear(){timers.current.forEach(clearTimeout);timers.current=[];}
  function requestApplause(){const run=++soundRun.current;setSoundStatus("pending");void play("applause").then(result=>{if(soundRun.current===run)setSoundStatus(result);});}

  function close(){if(ended.current)return;ended.current=true;clear();setModal(false);setRevealed(count);setActive(null);setLighting(null);if(dialog.current?.open)dialog.current.close();callbacks.current.onComplete();}
  function finishNow(){clear();setStill(true);setActive(null);setLighting(null);setRevealed(count);}
  useEffect(()=>{
    clear();played.current=false;ended.current=false;++soundRun.current;setSoundStatus("idle");
    if(!animate||!count){setRevealed(count);setModal(false);ended.current=true;callbacks.current.onComplete();return;}
    const d=dialog.current;if(!d)return;
    try{if(!d.open)d.showModal();}catch{setRevealed(count);setModal(false);ended.current=true;callbacks.current.onComplete();return;}
    callbacks.current.onStart();setModal(true);setRevealed(0);setActive(null);setLighting(null);
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const resize=()=>{const trophy=innerHeight<580?Math.min(48,Math.max(38,innerWidth*.06)):Math.min(98,Math.max(48,innerWidth*.09));setTrophySize(trophy);const height=innerHeight<580?Math.max(72,innerHeight*.26):innerHeight*.41;setSize(Math.floor(Math.max(72,Math.min(510,(innerWidth-42)/3,height))));};
    resize();window.addEventListener("resize",resize);
    const reduced=()=>{if(media.matches)finishNow();};
    if(media.matches)finishNow();
    else {
      setStill(false);
      const duration=(350+count*SPOTLIGHT_LEAD+(count-1)*REVEAL_STEP)/1000;
      void play("roll",{duration,rate:.88});
    }
    media.addEventListener("change",reduced);
    return()=>{clear();window.removeEventListener("resize",resize);media.removeEventListener("change",reduced);if(d.open)d.close();};
  },[count,animate,replay]);
  // Light the next step first, then reveal its actual player. Every stage
  // schedules only after the previous state committed (no timer batching).
  useEffect(()=>{
    if(!modal||still||ended.current||lighting!==null)return;
    const t=setTimeout(()=>{
      if(revealed>=count){setActive(null);return;}
      setLighting(order[revealed]);
    },revealed===0?350:REVEAL_STEP);
    timers.current.push(t);return()=>clearTimeout(t);
  },[modal,revealed,still,count,replay,lighting]);
  useEffect(()=>{
    if(!modal||still||lighting===null||ended.current)return;
    const t=setTimeout(()=>{
      setActive(lighting);setRevealed(revealed+1);setLighting(null);
      if(lighting!==0)void play("place",{rate:lighting===1?1.14:1});
    },SPOTLIGHT_LEAD);
    timers.current.push(t);return()=>clearTimeout(t);
  },[lighting,modal,still,revealed]);
  // Start the blast and the backing fanfare on the same rendered frame,
  // including the skip and reduced-motion paths.
  useEffect(()=>{
    if(modal&&count>0&&revealed>=count&&!played.current){
      played.current=true;
      requestApplause();
    }
  },[modal,revealed,count]);
  const complete=revealed>=count,visible=new Set(order.slice(0,revealed)),champion=players[0];
  const displayRank=active??order[Math.max(0,revealed-1)];
  const winnerHeading=champion?.id===personalWinnerId?"You win!":champion?.name+" wins!";
  const heading=!count?"No players finished":complete?(hasEqualScore(players,0)?"Joint highest score":winnerHeading):revealed?"Rank "+(displayRank+1)+": "+players[displayRank].name:"And the champions are…";
  function seatsView(inModal:boolean){
    return <div className={"podium reveal-podium"+(inModal?" modal-podium direct-podium":"")}>
      {[1,0,2].filter(i=>players[i]).map(i=>{
        const p=players[i],shown=inModal?visible.has(i):true,heroSize=size;
        return <div key={p.id} className="reveal-podium-seat" data-visible={shown} data-rank={i+1}>
          <div className="podium-hero-space" style={inModal?{height:heroSize+(i===0?trophySize+14:0)}:undefined}>
            {shown?(inModal?<div className="direct-podium-pop" data-still={still}>{i===0&&<Trophy/>}<CharacterAvatar {...p.look} size={heroSize} podiumFrame={i+1} clip={i===0?"Win":i===1?"Cheer":"Dance"} loop={false} className="direct-podium-character"/></div>:<>{i===0&&<Trophy/>}<RaceHero look={p.look} rank={i} podium size={i?86:108} celebrate={i===0?"Win":i===1?"Cheer":"Dance"}/></>):null}
          </div>
          {!inModal&&<b className="podium-player-name">{p.name}</b>}
          <div className="podium-pedestal" style={{height:inModal?undefined:122-i*25}}>
            {inModal&&shown&&<b className="podium-player-name">{p.name}</b>}
            <span>#{i+1}{shown&&<>{inModal?" · ":<br/>}{p.score.toLocaleString()}</>}</span>
            {shown&&hasEqualScore(players,i)&&<small>Equal score</small>}
          </div>
        </div>
      })}
    </div>;
  }
  const stage=active!==null?"rank-"+(active+1):complete?"complete":"intro";
  return <div className="podium-reveal" data-stage={modal?stage:"complete"}>
    {animate&&count>0&&<dialog ref={dialog} className="podium-cinema direct-cinema grounded-podium-cinema" data-still={still} style={{"--stadium-trophy-size":trophySize+"px"} as CSSProperties} aria-labelledby="podium-cinema-heading" data-stage={stage} data-lighting={lighting===null?undefined:lighting+1} onCancel={e=>{e.preventDefault();if(complete)close();else finishNow();}}>
      <StadiumBackdrop champion={complete} activeRank={lighting!==null?lighting+1:active===null?null:active+1} shownRanks={[...visible].map(i=>i+1)}/>
      <header className="podium-cinema-header" data-champion={complete}><div><small>FINAL PODIUM · CLASS CHAMPIONS</small><h2 id="podium-cinema-heading" aria-live="polite">{heading}</h2></div><div className="podium-header-actions"><button type="button" onClick={complete?close:finishNow}>{complete?"Return to results":"Skip reveal"}</button>{complete&&<div className="podium-audio-controls"><button type="button" aria-pressed={music} onClick={toggleMusic}>Music {music?"on":"off"}</button><button type="button" aria-pressed={effectsEnabled} onClick={onToggleEffects}>{effectsEnabled?"Effects on":"Effects off"}</button><button type="button" disabled={!effectsEnabled||soundStatus==="pending"} onClick={requestApplause}>{soundStatus==="played"?"Replay applause":soundStatus==="pending"?"Starting applause…":"Play applause"}</button><span role="status">{effectsEnabled&&soundStatus==="blocked"?"Tap Play applause to enable sound.":!effectsEnabled?"Effects muted.":""}</span></div>}</div></header>
      <div className="direct-stage-banner" data-champion={complete}>{complete&&champion?<><h2>{hasEqualScore(players,0)?"Joint highest score":winnerHeading}</h2><p>{champion.score.toLocaleString()} points</p></>:<p>{revealed?"Rank "+(displayRank+1)+" revealed":"The final three…"}</p>}</div>
      {seatsView(true)}
      {!still&&complete&&<Confetti/>}
    </dialog>}
    {!modal&&<><div className="podium-status" aria-live="polite"><span className="podium-kicker">FINAL RESULTS</span><h2>{heading}</h2>{champion&&<p>{champion.score.toLocaleString()} points{hasEqualScore(players,0)?" · Equal highest score; display order retained":""}</p>}</div>{seatsView(false)}{animate&&count>0&&<div className="podium-controls"><button type="button" onClick={()=>setReplay(n=>n+1)}>Replay podium</button></div>}</>}
  </div>;
}
