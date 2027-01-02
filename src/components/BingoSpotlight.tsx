"use client";
import {useEffect,useState,type ReactNode} from "react";
import {db} from "@/classroom/model";
import {BingoSignal} from "./BingoSignal";
import {spotlightLine} from "@/lib/bingoLineDisplay";
import {BingoPaperGrid} from "./BingoPaperGrid";
import {CharacterPicture} from "./CharacterPicture";
import {spotlightLook} from "@/lib/spotlightLook";
import {characterName} from "@/lib/characters";
import "./bingo-spotlight.css";

export type BingoSpotlightData={card:number[];marked:number[];away:number;look?:ReturnType<typeof spotlightLook>;name?:string|null;lastDraw?:number|null};
export type BingoBoardOptions={
 code?:string;revision:string;
 localSignal?:{letters:string[];near:number;progress?:number};localSpotlight?:BingoSpotlightData|null;
};
function valid(value:unknown):value is BingoSpotlightData {
 if(!value||typeof value!=="object")return false;
 const v=value as BingoSpotlightData;
 return (v.name==null||typeof v.name==="string"&&v.name.length<=40)&&Array.isArray(v.card)&&v.card.length===25&&new Set(v.card).size===25&&
  v.card.every((n,i)=>Number.isInteger(n)&&n>Math.floor(i%5)*15&&n<=((i%5)+1)*15)&&
  Array.isArray(v.marked)&&v.marked.every(n=>v.card.includes(n))&&(v.lastDraw==null||Number.isInteger(v.lastDraw)&&v.lastDraw>=1&&v.lastDraw<=75)&&Number.isInteger(v.away)&&v.away>=0&&v.away<=4;
}
export function BingoSpotlight({code,ticket,revision,local,showEmpty=false}:{code?:string;ticket?:string;revision:string;local?:BingoSpotlightData|null;showEmpty?:boolean}){
 const [remote,setRemote]=useState<BingoSpotlightData|null>(null);
 const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  setRemote(null);setStatus("loading");
  if(local!==undefined||(!code&&!ticket))return;
  const controller=new AbortController();
  void (async()=>{
   try{
    const {data,error}=await db().rpc("bingo_spotlight",{p_code:code??null,p_ticket:ticket??null})
     .abortSignal(AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]));
    if(controller.signal.aborted)return;
    if(error){setStatus("error");return;}
    setRemote(valid(data)?data:null);setStatus("ready");
   }catch{if(!controller.signal.aborted)setStatus("error");}
  })();
  return()=>controller.abort();
 },[code,ticket,revision,local!==undefined,attempt]);
 const data=local!==undefined?local:remote;
 if(!valid(data))return showEmpty&&local===undefined&&status==="error"?<aside className="cq-bingo-spotlight cq-bingo-spotlight-empty" aria-label="Bingo card spotlight">
  <small className="cq-spot-eyebrow">Spotlight unavailable</small>
  <small role="status">The card could not be loaded.</small>
  <button type="button" onClick={()=>retry(n=>n+1)}>Retry spotlight</button>
 </aside>:null;
 const look=spotlightLook(data.look);
 const marked=new Set(data.marked);
 const line=spotlightLine(data);
 return <aside className="cq-bingo-spotlight" data-winner={data.away===0} aria-label="Bingo card spotlight">
  <div className="cq-spot-header">
   <small className="cq-spot-eyebrow"><span aria-hidden="true">✦</span> Random spotlight</small>
   <h3>{data.away===0?"Bingo!":data.away<=2?"Near Bingo":"Bingo progress"}</h3>
   <div className="cq-spot-owner" data-hero={look?.characterId}>
    <div className="cq-spot-portrait" aria-hidden="true">
     {look ? <CharacterPicture {...look}/> :
      <svg viewBox="0 0 48 48" fill="currentColor"><circle cx="24" cy="16" r="9"/><path d="M7 42a17 15 0 0 1 34 0Z"/></svg>}
    </div>
    <span className={look ? "cq-spot-name sr-only" : "cq-spot-name"}>{data.name || "Card owner"}</span>
    {look && <span className="sr-only">{characterName(look.characterId)}</span>}
   </div>
   <span className="cq-spot-distance">{line?line.filled.length:0} of 5 on the closest line · {line?.percent??0}%</span>
   {data.lastDraw!=null&&<p className="cq-spot-draw" role="status">
    <span>Latest draw</span> <b>{"BINGO"[Math.floor((data.lastDraw-1)/15)]}{data.lastDraw}</b>
    <span>{data.card.includes(data.lastDraw)?"On this card":"Not on this card"}</span>
   </p>}
   {data.lastDraw==null&&<small>No draw for this card this round</small>}
  </div>
  <div className="bingo-card">
   <BingoPaperGrid card={data.card} marked={marked} spotlight={{line:line?.cells, latest:data.lastDraw}}/>
  </div>
  <small>{marked.size} {marked.size===1?"number":"numbers"} marked</small>
 </aside>;
}
export function BingoLeaderboardFrame({options,children,controls}:{options:BingoBoardOptions;children:ReactNode;controls?:ReactNode}){
 return <div className="cq-bingo-leader-frame">
  <BingoSignal code={options.code} revision={options.revision} local={options.localSignal} localSpotlight={options.localSpotlight}/>
  {controls&&<div className="cq-bingo-leader-controls">{controls}</div>}
  <div className="cq-bingo-leader-layout">
   <BingoSpotlight code={options.code} revision={options.revision} local={options.localSpotlight} showEmpty/>
   <div className="cq-bingo-rank-content">{children}</div>
  </div>
 </div>;
}
