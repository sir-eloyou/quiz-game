"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {RaceHero} from "@/components/RaceHero";
import {isCharacterId,characterDefaultColor,type CharacterLook} from "@/lib/characters";
import {teams} from "@/classroom/teams";
import {tugView,type TvFeed,type TvTug} from "@/lib/tvAction";
import type {useQuizSounds} from "@/lib/sounds";
import {Standings} from "./Standings";
import {TvModeFinale} from "../watch/TvModeFinale";
import "./match-tug.css";
const look=(id:string):CharacterLook=>{const characterId=isCharacterId(id)?id:"fox";return {characterId,color:characterDefaultColor(characterId),item:"none"}};
export function MatchTugBoard({feed,action,me,team,recovering,audio}:{feed:TvFeed;action:TvTug;me?:string;team?:number;recovering:boolean;audio:ReturnType<typeof useQuizSounds>}){
 const view=tugView(action),reveal=feed.phase==="reveal",final=feed.phase==="finished";
 const [ceremony,setCeremony]=useState<TvFeed>();
 const prev=useRef<string|undefined>(undefined);
 useEffect(()=>{if(recovering){prev.current=undefined;setCeremony(undefined);return}const before=prev.current;prev.current=feed.phase;if(before&&before!=="finished"&&final)setCeremony(feed)},[feed,final,recovering]);
 const finish=useCallback(()=>setCeremony(undefined),[]);
 const cue=useCallback((champion:boolean)=>{void audio.play(champion?"applause":"place")},[audio.play]);
 const leader=view.lead===null?null:teams[view.lead];
 const title=final?(leader?"Team "+leader.name+" wins!":"It’s a draw!"):reveal?"Round results":"Team rope track";
 return <>
  <section className="public-tug-board" aria-label="Live Tug of War action" data-phase={feed.phase} data-marker={view.marker.toFixed(2)}>
   <header><div><small>TEAM CHALLENGE</small><h2>{title}</h2></div><span>Round {feed.round} / {feed.total}</span></header>
   {team!==undefined&&teams[team]&&<p className="public-tug-you" style={{color:teams[team].color}}>You are Team {teams[team].name}</p>}
   <div className="public-tug-sides">{action.sides.map((s,i)=><div key={i} className="public-tug-side" data-side={i} data-pull={reveal&&s.roundHits>0} style={{"--team-color":teams[i].color} as React.CSSProperties}>
     <strong>Team {teams[i].name}</strong><RaceHero look={look(s.hero)} rank={i} size={92} celebrate={final&&view.lead===i?"Win":reveal&&s.roundHits>0?"Cheer":"Idle"} interactive={false}/>
     <span>{s.players} {s.players===1?"player":"players"}</span></div>)}</div>
   <div className="public-tug-rope" role="img" aria-label={`Rope marker: ${leader?leader.name+" leads":"teams tied"}`}><div className="public-tug-line"/><i className="public-tug-mid"/><b className="public-tug-marker" style={{left:view.marker+"%"}}>✦</b></div>
   <div className="public-tug-metrics">{action.sides.map((s,i)=><div key={i} style={{borderColor:teams[i].color}}><b>{s.hits} confirmed {s.hits===1?"hit":"hits"}</b><span>{(i===0?view.blaze:view.tide).toFixed(2)} hits/player</span>{reveal&&<strong>+{s.roundHits} this round</strong>}</div>)}</div>
   <p>Highest average fully correct hits per player wins. Individual points stay in the leaderboard.</p>
  </section>
  <Standings players={feed.players} phase={feed.phase} me={me} podium={false} animateRanks sharedAudio={audio}/>
  {ceremony&&<TvModeFinale feed={ceremony} play={cue} onComplete={finish}/>}
 </>;
}
