"use client";
import {useEffect,useState,type ReactNode} from "react";
import {db} from "@/classroom/model";
import {BingoSignal} from "./BingoSignal";
import "./bingo-spotlight.css";

export type BingoSpotlightData={card:number[];marked:number[];away:number};
export type BingoBoardOptions={
 code?:string;revision:string;
 localSignal?:{letters:string[];near:number};localSpotlight?:BingoSpotlightData|null;
};
function valid(value:unknown):value is BingoSpotlightData {
 if(!value||typeof value!=="object")return false;
 const v=value as BingoSpotlightData;
 return Array.isArray(v.card)&&v.card.length===25&&new Set(v.card).size===25&&
  v.card.every((n,i)=>Number.isInteger(n)&&n>Math.floor(i%5)*15&&n<=((i%5)+1)*15)&&
  Array.isArray(v.marked)&&v.marked.every(n=>v.card.includes(n))&&(v.away===1||v.away===2);
}
export function BingoSpotlight({code,ticket,revision,local}:{code?:string;ticket?:string;revision:string;local?:BingoSpotlightData|null}){
 const [remote,setRemote]=useState<BingoSpotlightData|null>(null);
 useEffect(()=>{
  setRemote(null);
  if(local!==undefined||(!code&&!ticket))return;
  const controller=new AbortController();
  void (async()=>{
   try{
    const {data,error}=await db().rpc("bingo_spotlight",{p_code:code??null,p_ticket:ticket??null})
     .abortSignal(AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]));
    if(!controller.signal.aborted&&!error&&valid(data))setRemote(data);
   }catch{/* Unavailable until the separately approved review migration is applied. */}
  })();
  return()=>controller.abort();
 },[code,ticket,revision,local!==undefined]);
 const data=local!==undefined?local:remote;
 if(!valid(data))return null;
 const marked=new Set(data.marked);
 return <aside className="cq-bingo-spotlight" aria-label="Anonymous near-Bingo spotlight">
  <small className="cq-spot-eyebrow">✦ Random spotlight</small>
  <strong>Near Bingo</strong>
  <span className="cq-spot-distance">{data.away} {data.away===1?"square":"squares"} away</span>
  <div className="cq-spot-grid" aria-label="Anonymous Bingo card">
   {[..."BINGO"].map(l=><b key={l} className="cq-spot-letter">{l}</b>)}
   {data.card.map(n=><span key={n} data-marked={marked.has(n)} aria-label={n+(marked.has(n)?", marked":"")}>{n}</span>)}
  </div>
  <small>Anonymous · no player name or ID</small>
 </aside>;
}
export function BingoLeaderboardFrame({options,children}:{options:BingoBoardOptions;children:ReactNode}){
 return <>
  <BingoSignal code={options.code} revision={options.revision} local={options.localSignal}/>
  <div className="cq-bingo-leader-layout">
   <BingoSpotlight code={options.code} revision={options.revision} local={options.localSpotlight}/>
   <div className="cq-bingo-rank-content">{children}</div>
  </div>
 </>;
}
