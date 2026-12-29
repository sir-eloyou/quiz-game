"use client";
import {useEffect,useMemo,useState,useRef,useCallback,type CSSProperties} from "react";
import {tvFinaleOutcome,tvPodium,type RankedGroup} from "@/lib/tvFinale";
import {tugView,type TvFeed} from "@/lib/tvAction";
import {RaceHero} from "@/components/RaceHero";
import {RaceRoad} from "@/classroom/RaceCameraTrack";
import {isCharacterId,characterDefaultColor,type CharacterLook} from "@/lib/characters";
import {teams} from "@/classroom/teams";
import "./tv-finale.css";

const FINALE_MS=5000;
function look(hero:string):CharacterLook{
 const characterId=isCharacterId(hero)?hero:"fox";
 return {characterId,color:characterDefaultColor(characterId),item:"none"};
}
export function useTvFinaleSound(){
 const [enabled,setEnabled]=useState(false),active=useRef(false),audio=useRef<AudioContext|null>(null),sources=useRef(new Set<AudioBufferSourceNode>());
 const stop=useCallback(()=>{for(const source of sources.current)try{source.stop()}catch{}sources.current.clear()},[]);
 const toggle=useCallback(()=>{
  if(active.current){active.current=false;setEnabled(false);stop();return}
  try{const ctx=audio.current??new AudioContext();audio.current=ctx;active.current=true;setEnabled(true);void ctx.resume().catch(()=>{active.current=false;setEnabled(false)})}catch{active.current=false;setEnabled(false)}
 },[stop]);
 const cue=useCallback((champion:boolean)=>{
  const ctx=audio.current;if(!active.current||!ctx||ctx.state!=="running"||document.hidden)return;
  try{
   // Non-musical original impact puff: no melody or third-party recording.
   const duration=champion ? .55 : .2,n=Math.ceil(ctx.sampleRate*duration),buffer=ctx.createBuffer(1,n,ctx.sampleRate),data=buffer.getChannelData(0);
   for(let i=0;i<n;i++){const p=i/n;data[i]=(Math.random()*2-1)*Math.pow(1-p,champion?1.4:2)}
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),at=ctx.currentTime;
   filter.type="lowpass";filter.frequency.setValueAtTime(champion?950:540,at);filter.frequency.exponentialRampToValueAtTime(100,at+duration);
   gain.gain.setValueAtTime(champion ? .45 : .25,at);gain.gain.exponentialRampToValueAtTime(.001,at+duration);
   source.buffer=buffer;source.connect(filter).connect(gain).connect(ctx.destination);sources.current.add(source);
   source.onended=()=>{sources.current.delete(source);source.disconnect();filter.disconnect();gain.disconnect()};source.start(at);
  }catch{}
 },[]);
 useEffect(()=>{const hide=()=>{if(document.hidden)stop()};document.addEventListener("visibilitychange",hide);return()=>{stop();active.current=false;void audio.current?.close().catch(()=>{});audio.current=null;document.removeEventListener("visibilitychange",hide)}},[stop]);
 return {enabled,toggle,cue};
}
function Trophy(){return <svg className="tv-finale-trophy" viewBox="0 0 64 64" role="img" aria-label="Highest score trophy"><path fill="#ffba38" d="M13 8H4v13c0 10 7 17 19 18v-7C15 31 11 27 11 21v-6h4zm38 0h9v13c0 10-7 17-19 18v-7c8-1 12-5 12-11v-6h-4z"/><path fill="#ffe27a" d="M13 4h38v19c0 11-8 20-15 22v8h12v7H16v-7h12v-8C21 43 13 34 13 23z"/><path fill="#b4751e" d="m32 12 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/></svg>}
function FinaleOpening({feed,outcome}:{feed:TvFeed;outcome:ReturnType<typeof tvFinaleOutcome>}){
 const tug=feed.action?.kind==="tug"?feed.action:undefined;
 const tugState=tug?tugView(tug):null;
 return <div className="tv-finale-opening">
   <small>{feed.mode.toUpperCase()} · GAME COMPLETE</small><h2>{outcome.title}</h2><p>{outcome.detail}</p>
   {outcome.kind==="race"&&<div className="tv-finale-race">
    <div className="tv-finale-checker" aria-hidden="true"/>
    {outcome.winner&&outcome.winner.players.slice(0,2).map((p,i)=><div className="tv-finale-driver" key={p.name}><strong>{p.name} · {p.score.toLocaleString()} pts</strong>{feed.action?.kind==="race"?<RaceRoad name={p.name} look={look(p.hero)} rank={i} position={1} focusPosition={0} view="overview" run={false} finish reached readOnly/>:<RaceHero look={look(p.hero)} rank={i} celebrate="Win" interactive={false} size={102}/>}</div>)}
   </div>}
   {outcome.kind==="tug"&&tug&&tugState&&<div className="tv-finale-rope">
    {tug.sides.map((side,i)=><div key={i} className="tv-finale-team" style={{color:teams[i].color}}><RaceHero look={look(side.hero)} rank={i} celebrate={tugState.lead===i?"Win":"Idle"} interactive={false} size={104}/><b>{teams[i].name}</b><span>{(i===0?tugState.blaze:tugState.tide).toFixed(2)} hits/player</span></div>)}
    <div className="tv-finale-hemp" role="img" aria-label="Final rope marker"><i style={{"--final-marker":tugState.marker+"%"} as CSSProperties}/></div>
   </div>}
   {(outcome.kind==="quiz"||outcome.kind==="boss"||outcome.kind==="tug"&&!tug)&&<div className="tv-finale-orbit" aria-hidden="true"><i/><i/><span>✦</span></div>}
 </div>;
}
function PodiumSeat({group,shown,active}:{group:RankedGroup;shown:boolean;active:boolean}){
 const top=group.rank===1,tied=group.players.length>1;
 return <div className="tv-finale-seat" data-rank={group.rank} data-shown={shown} data-active={active} aria-hidden={!shown}>
   <div className="tv-finale-spotlight" aria-hidden="true"/>
   <div className="tv-finale-heroes">
    {top&&shown&&<Trophy/>}
    {shown&&group.players.slice(0,2).map((p,i)=><RaceHero key={p.name} look={look(p.hero)} rank={i} celebrate={top?"Win":"Cheer"} interactive={false} size={104}/>)}
   </div>
   <div className="tv-finale-pedestal">
    <span>#{group.rank}{tied?" · Tied":""}</span>
    {shown&&<><strong>{group.players.slice(0,3).map(p=>p.name).join(" · ")}{group.players.length>3?" +"+(group.players.length-3)+" tied":""}</strong><small>{group.score.toLocaleString()} points</small></>}
   </div>
 </div>;
}
export function TvModeFinale({feed,play,onComplete}:{feed:TvFeed;play:(champion:boolean)=>void;onComplete:()=>void}){
 const groups=useMemo(()=>tvPodium(feed.players),[feed]);
 const outcome=tvFinaleOutcome(feed,feed.action?.kind==="tug"?tugView(feed.action).lead:undefined);
 const [seen,setSeen]=useState<number[]>([]),[stage,setStage]=useState<"opening"|"podium"|"champion">("opening");
 const active=seen.at(-1),top=groups.at(-1),finished=stage==="champion";
 useEffect(()=>{
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timers:ReturnType<typeof setTimeout>[]=[];
  if(reduced){setSeen(groups.map(g=>g.rank));setStage("champion")}
  else{
   timers.push(setTimeout(()=>setStage("podium"),1050));
   const first=groups.length===1?1900:groups.length===2?1600:1300;
   groups.forEach((g,i)=>timers.push(setTimeout(()=>{setSeen(prev=>[...prev,g.rank]);if(g.rank===1)setStage("champion");play(g.rank===1)},first+i*950)));
   if(!groups.length)timers.push(setTimeout(()=>setStage("champion"),1700));
  }
  timers.push(setTimeout(onComplete,FINALE_MS));
  return()=>timers.forEach(clearTimeout);
 },[groups,onComplete,play]);
 return <section className="tv-mode-finale" data-kind={outcome.kind} data-stage={stage} data-duration={FINALE_MS} aria-label="Final scores ceremony">
  <div className="tv-finale-sky" aria-hidden="true"/>
  <FinaleOpening feed={feed} outcome={outcome}/>
  <div className="tv-finale-podium" aria-hidden={stage==="opening"}>
   <small>{feed.mode==="Boss Battle"||feed.mode==="Tug of War"?"TOP INDIVIDUAL SCORES":"FINAL SCORES"}</small>
   <h2 aria-live="polite">{!groups.length?"Game complete":finished?(top!.players.length>1?"Joint highest score":top!.players[0].name+" wins!"):(active!==undefined?"Rank "+active+" revealed":"Final podium")}</h2>
   {!groups.length?<p className="tv-finale-neutral">No scored winner. Keep learning and try again!</p>:<div className="tv-finale-podium-seats">{[2,1,3].map(rank=>{const group=groups.find(g=>g.rank===rank);return group?<PodiumSeat key={rank} group={group} shown={seen.includes(rank)} active={active===rank}/>:null})}</div>}
   {finished&&!!groups.length&&<div className="tv-finale-confetti" aria-hidden="true">{Array.from({length:42},(_,i)=><i key={i} style={{"--x":(i*43%101)+"%","--fall":(i%9)*.04+"s","--color":["#ffe49a","#78efd9","#c099ff","#ff888b"][i%4]} as CSSProperties}/>)}</div>}
   {finished&&<p className="tv-finale-return">Final leaderboard is next.</p>}
  </div>
 </section>;
}
