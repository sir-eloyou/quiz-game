"use client";
import { useEffect,useRef,useState } from "react";
import { RaceCameraControls,RaceRoad,useRaceCameraView,useRaceMotion,revealRaceRoad,raceRoadVisible } from "./RaceCameraTrack";
import {scorePosition} from "@/lib/race-camera";
import type { Power, State, Row } from "./model";
import "./circuit.css";

const powers = [
  ["freeze","❄","Freeze","Lock your speed bonus now. The deadline stays the same."],
  ["double", "2×", "Double points", "Double the points of a correct answer."],
  ["shield", "◆", "Shield", "Keep your streak if your answer is wrong."],
  ["hint", "−2", "Hint", "Remove two incorrect choices."],
] as const;
export function PowerBar({
  s,
  locked,
  use,
  demo,
}: {
  s: State;
  locked: boolean;
  use: (power: Power) => void;
  demo: boolean;
}) {
  const used = s.powers || {};
  const selected = powers.find(([key]) => used[key] === s.idx);
  const canHint =
    ["Multiple choice", "Image quiz"].includes(s.q.kind) &&
    s.q.options.length >= 4;
  return (
    <div className="power-bar">
      <strong>
        {demo ? "Try a power for Ari" : "Power-ups"} · One use each
      </strong>
      <div>
        {powers.filter(([key])=>key!=="freeze"||(!s.racing&&s.speedScoring)).map(([key, icon, label, info]) => (
          <button
            type="button"
            key={key}
            title={info}
            aria-pressed={selected?.[0] === key}
            disabled={
              (key==="double"&&(s.roundBonus==="double"||s.roundBonus==="final")) ||
              locked ||
              !!selected ||
              used[key] !== undefined ||
              (key === "hint" && !canHint)
            }
            onClick={() => use(key)}
          >
            <b>{icon}</b>
            {label}
            {used[key] !== undefined && " ✓"}
          </button>
        ))}
      </div>
      <small role="status">
        {selected
          ? selected[2] + " active · " + (selected[0] === "shield" && s.challenge === "survival" ? "Protect your life on a miss or timeout and your streak on a wrong answer." : selected[3])
          : "Choose one before answering. Hint needs 4+ choices."}
      </small>
    </div>
  );
}
// Remembers the selected racer between the open/reveal presentation mounts in this tab.
let lastFocus:string|null=null;
export function Circuit({ s, list, presentationActive, presentationSettled, onPresentationComplete, onReturn }: { s: State; list: Row[]; presentationActive?:boolean; presentationSettled?:boolean; onPresentationComplete?:()=>void; onReturn?:()=>void }) {
 const [selected,select]=useState<string|null>(lastFocus);
 const track=useRef<HTMLElement>(null);
 useEffect(()=>{if(s.host&&s.phase==="reveal")track.current?.scrollIntoView({block:"start",behavior:"instant"})},[s.host,s.phase,s.idx]);
 const [view,changeView]=useRaceCameraView();
 const live=s.phase==="open",final=s.idx===s.total-1,finish=!live&&final;

 const old=[...s.board].sort((a,b)=>b.previous-a.previous);
 const former=new Map(old.map((p,i)=>[p.id,i]));
 const max=Math.max(1,s.distance||s.total*1000),peak=Math.max(1,list[0]?.score||0);
 function from(p:Row){return scorePosition(p.previous,max)}
 function to(p:Row){return live?from(p):final?scorePosition(p.score,max)/scorePosition(peak,max):scorePosition(p.score,max)}
 const hasMovement=!live&&list.some(p=>to(p)>from(p));
 const {ready,moving,phase}=useRaceMotion(String(s.idx)+":"+s.phase,onPresentationComplete,presentationActive!==false, presentationActive?()=>raceRoadVisible(track.current):undefined, hasMovement);
 useEffect(()=>{if(presentationActive)revealRaceRoad(track.current)},[presentationActive,s.idx]);
 function position(p:Row){return ready?to(p):from(p)}
 const focused=list.find(p=>p.id===selected)??list.find(p=>p.id===s.mine)??list[0];
 const focusRank=Math.max(0,list.findIndex(p=>p.id===focused?.id)),page=Math.floor(focusRank/5),start=page*5,pages=Math.ceil(list.length/5);
 const focusPosition=focused?position(focused):0,leaderPosition=list[0]?position(list[0]):0;
 const mover=list.reduce((best,p,i)=>Math.max(best,(former.get(p.id)??i)-i),0);
 function follow(id:string){select(id);lastFocus=id}
 function changePage(next:number){const first=list[next*5];if(first)follow(first.id)}
 return <section ref={track} className="circuit race-camera-stage" data-reveal={!live} data-moving={moving} data-playback-state={phase} aria-label="Race track">
   <header><div><small>QUIZ GRAND PRIX · RACE LEADERBOARD</small><h2>{live?"Live grid":final?"Finish line":"Race track"}</h2></div><b>{final?"Final lap":"Lap "+(s.idx+1)+" / "+s.total}</b></header>
   {presentationActive&&onReturn&&<div className="race-presentation-controls"><p role="status">{presentationSettled?(s.autoNext&&!s.paused?"Race complete · Returning to review.":"Race complete · Stay here until you are ready.") :hasMovement?"Race playback · Watch the runners move.":"No position changes this round."}</p><button type="button" onClick={onReturn}>{presentationSettled?"Return to results":"Return to results now"}</button></div>}
   {finish&&<div className="race-finish-banner"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"><path d="M4 3h2v18H4zM7 4h14v11H7z"/><path fill="#25364d" d="M7 4h3.5v3.5H7zM14 4h3.5v3.5H14zM10.5 7.5H14V11h-3.5zM17.5 7.5H21V11h-3.5zM7 11h3.5v4H7zM14 11h3.5v4H14z"/></svg><div><strong>Final lap · Finish line</strong><small>Finish-line positions reflect earned scores; tied leaders may cross together.</small></div></div>}
   <RaceCameraControls view={view} change={changeView} focusName={focused?.name??"leader"} focusPosition={focusPosition} leaderPosition={leaderPosition}>
    <label className="race-focus">Follow racer<select aria-label="Follow racer" value={focused?.id??""} onChange={e=>follow(e.target.value)}>{list.map((p,i)=><option key={p.id} value={p.id}>#{i+1} · {p.name}{p.id===s.mine?" (you)":""}</option>)}</select></label>
   </RaceCameraControls>
   {list.slice(start,start+5).map((p,lane)=>{
      const rank=start+lane,gain=(former.get(p.id)??rank)-rank;
      const run=!live&&moving&&to(p)>from(p)&&!s.paused;
      const reached=finish&&p.score>0&&p.score===list[0]?.score;
      return <div className={"lane"+(p.id===s.mine?" my-lane":"")} key={p.id} data-racer={p.id} data-rank={rank+1}>
        <div className="driver"><b>#{rank+1}</b><strong>{p.name}</strong>{live&&p.answered&&<em>✓ In</em>}{gain>0&&<em>↑ {gain}</em>}{p.last?.power&&<span>{powers.find(([key])=>key===p.last?.power)?.[2]}</span>}{reached&&ready&&!moving&&<em className="race-finish-status">Finish reached</em>}<b>{p.score.toLocaleString()}</b></div>
        <RaceRoad name={p.name} look={p.look} rank={rank} position={position(p)} focusPosition={focusPosition} view={view} run={run} finish={finish} reached={reached}/>
      </div>
   })}
   <footer>{pages>1&&<button disabled={!page} onClick={()=>changePage(page-1)} aria-label="Previous racers">‹</button>}<span>{pages>1?`Ranks ${start+1}–${Math.min(start+5,list.length)} of ${list.length}`:mover>0?"Biggest climb ↑ "+mover:"Ranked by game points"}</span>{pages>1&&<button disabled={page>=pages-1} onClick={()=>changePage(page+1)} aria-label="Next racers">›</button>}</footer>
 </section>;
}
