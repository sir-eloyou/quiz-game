"use client";
import {useEffect,useRef} from "react";
import type {useQuizSounds} from "@/lib/sounds";
import {RaceRoad,revealRaceRoad,useRaceMotion} from "@/classroom/RaceCameraTrack";
import {isCharacterId,characterDefaultColor,type CharacterLook} from "@/lib/characters";
import {scorePosition} from "@/lib/race-camera";
import type {MatchRaceAction,MatchRaceInput} from "@/lib/matchRace";
import {Standings} from "./Standings";
import "@/classroom/circuit.css";
import "./match-race.css";
function look(hero:string):CharacterLook {
 const characterId=isCharacterId(hero)?hero:"fox";
 return {characterId,color:characterDefaultColor(characterId),item:"none"};
}
export function MatchRaceBoard({frame,action,me,spectator=false,sharedAudio}:{frame:MatchRaceInput;action:MatchRaceAction;me?:string;spectator?:boolean;sharedAudio?:ReturnType<typeof useQuizSounds>}){
 const root=useRef<HTMLElement>(null);
 const reveal=frame.phase==="reveal",final=frame.phase==="finished";
 const active=reveal&&action.animate;
 const motion=useRaceMotion("public-match:"+frame.round+":"+frame.phase,undefined,active,undefined,action.animate);
 const animationKey=frame.round+":"+frame.phase;
 useEffect(()=>{
  if(spectator||!active)return;
  const raf=requestAnimationFrame(()=>revealRaceRoad(root.current));
  return()=>cancelAnimationFrame(raf);
 },[animationKey,active,spectator]);
 const previous=new Map(action.previous.map(p=>[p.name,p.score]));
 const oldScore=(p:MatchRaceInput["players"][number])=>previous.get(p.name)??p.score;
 // Keep the board at the confirmed previous positions while the actual race
 // advances. The leaderboard rises gradually once movement finishes.
 const release=!active||motion.phase==="hold"||motion.phase==="settled";
 const display=frame.players.map(p=>({...p,score:release?p.score:oldScore(p)}));
 const sorted=[...frame.players].sort((a,b)=>b.score-a.score);
 const shown=sorted.slice(0,4);
 const own=frame.players.find(p=>p.name===me);
 if(!spectator&&own&&!shown.some(p=>p.name===own.name))shown.splice(3,1,own);
 const lanes=active?[...shown].sort((a,b)=>oldScore(b)-oldScore(a)) : shown;
 const peak=scorePosition(sorted[0]?.score??0,action.distance);
 const before=(p:MatchRaceInput["players"][number])=>scorePosition(oldScore(p),action.distance);
 const after=(p:MatchRaceInput["players"][number])=>{
   const current=scorePosition(p.score,action.distance);
   // For final placement only, the winner reaches the finish marker.
   // Revealed laps move from real previously released scores.
   return final&&peak>0?current/peak:current;
 };
 const displayedRank=(p:MatchRaceInput["players"][number])=>1+display.filter(x=>x.score>(release?p.score:oldScore(p))).length;
 return <>
  <section ref={root} className={"match-race-track"+(spectator?" tv-action race-camera-stage":"")} aria-label="Live racing action" data-scene="race" data-public-match="true" data-playback-state={active?motion.phase:"settled"} data-round={frame.round}>
   <div className="match-race-head"><div><small>QUIZ GRAND PRIX</small><h2>{final?"Finish line":reveal?"Race results":"Live race track"}</h2></div><span>{final?"Final positions":reveal?"Released round scores":"Last released scores"}</span></div>
   <p className="match-race-sub">Lap {Math.min(frame.round,frame.total)} / {frame.total} · Positions reflect released points.</p>
   {lanes.length===0?<p>Racers will appear when they join.</p>:<div className="match-race-lanes">
    {lanes.map((p,i)=>{
      const position=active&&!motion.ready?before(p):after(p);
      const reached=final&&p.score>0&&p.score===sorted[0]?.score;
      return <div className="match-race-lane" key={p.name} data-driver={p.name}>
        <div className="match-race-driver"><strong>#{displayedRank(p)} · {p.name}{p.name===me?" · You":""}</strong><b>{(release?p.score:oldScore(p)).toLocaleString()} pt{reveal&&p.score>oldScore(p)&&<small> +{p.score-oldScore(p)}</small>}</b></div>
        <RaceRoad name={p.name} look={look(p.hero)} rank={i} position={position} focusPosition={0} view="overview" run={active&&motion.moving&&p.score>oldScore(p)} finish={final} reached={reached} readOnly/>
      </div>
    })}
   </div>}
   {sorted.length>shown.length&&<p className="match-race-sub">{spectator?"Top four racers":"Top racers and your lane"} · Full leaderboard {spectator?"alongside":"below"}.</p>}
  </section>
  <div className={spectator?"tv-leaderboard match-race-leaderboard":"match-race-leaderboard"} aria-label="Released race leaderboard"><Standings players={display} phase={frame.phase} me={me} spectator={spectator} podium={!spectator} sharedAudio={sharedAudio} animateRanks last={frame.round===frame.total}/></div>
 </>;
}
