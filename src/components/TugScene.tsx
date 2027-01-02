"use client";
import {useSyncExternalStore} from "react";
import {RaceHero} from "@/components/RaceHero";
import {characterDefaultColor,isCharacterId,type CharacterLook} from "@/lib/characters";
import {teams} from "@/classroom/teams";
import "@/classroom/arena.css";
import "./tug-scene.css";

export function tugHeroLook(id:string):CharacterLook {
  const characterId=isCharacterId(id)?id:"fox";
  return {characterId,color:characterDefaultColor(characterId),item:"none"};
}

type Side={name:string;detail:string;look:CharacterLook;roundHits:number};
const wave=[
  "M0 18 C30 18 45 9 75 18 S120 27 150 18 S200 10 240 18",
  "M0 18 C30 18 45 27 75 18 S120 9 150 18 S200 26 240 18",
  "M0 18 C30 18 45 12 75 18 S120 24 150 18 S200 13 240 18",
  "M0 18 C30 18 45 9 75 18 S120 27 150 18 S200 10 240 18"
].join(";");

const motionQuery="(prefers-reduced-motion: reduce)";
function subscribeMotion(update:()=>void){
  const media=window.matchMedia(motionQuery);
  media.addEventListener("change",update);
  return ()=>media.removeEventListener("change",update);
}

function RopeWave({moving}:{moving:boolean}){
  const reduced=useSyncExternalStore(subscribeMotion,()=>window.matchMedia(motionQuery).matches,()=>true);
  return <svg className="cq-tug-rope-wave" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
    {[{color:"#71402b",width:12},{color:"#f3bc72",width:8},{color:"#b87843",width:3,dash:"3 7"}].map((s,i)=>
      <path key={i} d="M0 18 H240" fill="none" stroke={s.color} strokeWidth={s.width}
        strokeLinecap="round" strokeDasharray={s.dash} vectorEffect="non-scaling-stroke">
        {moving&&!reduced&&<animate attributeName="d" dur="0.48s" repeatCount="indefinite" values={wave}/>}
      </path>)}
  </svg>;
}

// One visual treatment for classroom, public matches and spectator TV.
export function TugScene({sides,marker,previousMarker=marker,direction,active,finalLeader,interactive=false,markerLabel}:{
  sides:[Side,Side];marker:number;previousMarker?:number;direction:0|1|null;active:boolean;
  finalLeader?:number|null;interactive?:boolean;markerLabel:string;
}){
  const moving=active&&direction!==null;
  return <div className="pull-field cq-tug-scene" data-tug-motion={moving?(direction===0?"left":"right"):undefined}>
    {sides.map((side,i)=>{
      const role=moving?(i===direction?"puller":"dragged"):"steady";
      const clip=role==="puller"?"Cheer":role==="dragged"?"Sad":
        finalLeader!=null?(i===finalLeader?"Win":"Sad"):"Idle";
      return <div key={i} className="pull-side" data-side={i} data-tug-role={role}
        data-pull={moving&&side.roundHits>0} style={{color:teams[i].color}}>
        <RaceHero look={side.look} rank={i} size={128} celebrate={clip} interactive={interactive} tugGrip={i as 0|1}/>
        <b>{side.name}</b><span>{side.detail}</span>
      </div>;
    })}
    <div className="hemp" role="img" aria-label={markerLabel}>
      <RopeWave moving={moving}/>
      <div style={{left:marker+"%","--tug-from":previousMarker+"%","--tug-to":marker+"%"} as React.CSSProperties}><i/></div>
    </div>
  </div>;
}
