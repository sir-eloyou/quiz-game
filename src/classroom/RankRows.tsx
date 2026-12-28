"use client";
import {useEffect,useState,type CSSProperties,type Ref} from "react";
import type {Row} from "./model";
import {RaceHero} from "@/components/RaceHero";
import {TeamLabel} from "./Battle";
import {characterDefaultColor,isCharacterId,isCharacterColor,isCharacterItem,type CharacterLook} from "@/lib/characters";
import "./rank-movement.css";
function Count({ from, to }: { from: number; to: number }) {
  const [n, set] = useState(from);
  useEffect(() => {
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    function step(now: number) {
      const f = Math.min(1, (now - start) / 950);
      set(Math.round(from + (to - from) * (1 - (1 - f) ** 3)));
      if (f < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return <>{n.toLocaleString()}</>;
}

export function RankRows({rows,previous,gains,winner=false,compact=false,highlight=false,settled=false,focus=false,before=false,gridRef,onRowRef,mine}:{rows:Row[];mine?:string;previous:Map<string,number>;gains:Map<string,number>;winner?:boolean;compact?:boolean;highlight?:boolean;settled?:boolean;focus?:boolean;before?:boolean;gridRef?:Ref<HTMLDivElement>;onRowRef?:(id:string,el:HTMLDivElement|null)=>void}){
 const peak=Math.max(1,...rows.map(p=>before?p.previous:p.score));
 return <div ref={gridRef} className={"rank-grid"+(focus?" ceremony-grid":"")} data-overview={compact}>
 {rows.map((p,i)=>{
  const gain=before?0:gains.get(p.id)||0,former=previous.get(p.id)??i,score=before?p.previous:p.score;
  const offset=!compact&&former<rows.length?(former-i)*78:0;
  // Preserve the safe fallback used by the former compact picture, including
  // older saved rooms that refer to a retired hero, color or item.
  const raw=p.look;
  const characterId=isCharacterId(raw?.characterId)?raw.characterId:"fox";
  const look:CharacterLook={...raw,characterId,color:isCharacterColor(raw?.color)?raw.color:characterDefaultColor(characterId),item:isCharacterItem(raw?.item)?raw.item:"none"};
  return <div key={p.id} ref={el=>{onRowRef?.(p.id,el)}} className={"race rank-row "+(p.id===mine?"own ":"")+(focus?"ceremony-row":"")} data-rising={gain>0&&highlight} data-rise={focus&&gain>0&&!before} data-animate={!focus&&highlight&&!compact} style={{"--rank-offset":offset+"px"} as CSSProperties}>
   <div className="meter" style={{width:100*score/peak+"%"}}/>
   <strong className={"rank-number"+(focus?" ceremony-rank":"")} aria-label={"Rank "+(i+1)}>{i+1}</strong>
   {/* Compact is a layout choice, not a rendering mode. RaceHero shares one atlas and registers only visible rows. */}
   <RaceHero look={look} rank={i} size={compact?48:62} celebrate={before?"Idle":winner&&i<3?"Win":gain>0?"Top move":p.last?.correct?"Cheer":"Idle"}/>
   <div className={"grow rank-name"+(focus?" ceremony-name":"")}><b>{p.name}</b><small><TeamLabel team={p.team}/>{!before&&p.streak>=3?"🔥 "+p.streak:""}</small>
    {gain>0&&<span className="rank-rise" aria-label={"Up "+gain+" places, from rank "+(former+1)+" to "+(i+1)}>↑ {gain} <span>places</span></span>}
   </div>
   <div className="rank-points"><span className={focus?"ceremony-score":undefined}><Count from={winner||settled||focus?score:p.previous||0} to={score}/></span>{!focus&&!before&&!!p.last?.points&&!compact&&<small className="gold">+{p.last.points}</small>}</div>
  </div>
 })}
 </div>
}
