"use client";
import {useEffect,useRef,useState} from "react";
import {db} from "@/classroom/model";
import {playBingoSting} from "@/lib/sounds";
import "./bingo-signal.css";

type Signal={letters:string[];near:number};
const letters=[..."BINGO"];
export function BingoSignal({code,ticket,revision}:{code?:string;ticket?:string;revision?:string}){
 const [signal,setSignal]=useState<Signal|null>(null);
 useEffect(()=>{
  setSignal(null);
  if(!code&&!ticket)return;
  let stopped=false,request:AbortController|undefined,timer:ReturnType<typeof setTimeout>;
  async function read(){
   clearTimeout(timer);request?.abort();
   if(document.hidden){setSignal(null);return}
   const current=request=new AbortController();
   try{
    const {data,error}=await db().rpc("bingo_signal",{p_code:code??null,p_ticket:ticket??null})
     .abortSignal(AbortSignal.any([current.signal,AbortSignal.timeout(8000)]));
    if(stopped||current.signal.aborted)return;
    if(error||!data||!Array.isArray(data.letters)||typeof data.near!=="number")setSignal(null);
    else setSignal({letters:data.letters.filter((l:unknown)=>typeof l==="string"&&letters.includes(l)),near:Math.max(0,data.near)});
   }catch{if(!stopped&&!current.signal.aborted)setSignal(null)}
   if(!stopped&&!current.signal.aborted)timer=setTimeout(read,4000);
  }
  const visible=()=>{if(!document.hidden)void read();else{request?.abort();clearTimeout(timer);setSignal(null)}};
  void read();document.addEventListener("visibilitychange",visible);
  return()=>{stopped=true;request?.abort();clearTimeout(timer);document.removeEventListener("visibilitychange",visible)};
 },[code,ticket,revision]);
 return <div className="cq-bingo-signal" aria-label="Bingo proximity">
  <div className="cq-bingo-letters" aria-hidden="true">{letters.map(l=><b key={l} data-near={signal?.letters.includes(l)??false}>{l}</b>)}</div>
  <p role="status">{signal&&signal.near>0
    ? "Near Bingo · "+signal.near+" "+(signal.near===1?"player or team":"players or teams")+" one square away"
    : signal?"No near-Bingo line yet":"Bingo letters"}</p>
 </div>;
}
export function BingoCelebration({eventKey, sound}:{eventKey?:string;sound:boolean}){
 const last=useRef("");const [active,setActive]=useState(false);
 useEffect(()=>{
  if(!eventKey){setActive(false);return}
  if(last.current!==eventKey){
   last.current=eventKey;setActive(true);
   let seen=false;
   try{seen=sessionStorage.getItem("cq.bingo.celebrated."+eventKey)==="1";
     sessionStorage.setItem("cq.bingo.celebrated."+eventKey,"1")}catch{}
   if(!seen&&sound)playBingoSting();
   if(seen){setActive(false);return}
  }
  const timer=setTimeout(()=>setActive(false),4000);
  return()=>clearTimeout(timer);
 },[eventKey,sound]);
 return active?<div className="cq-bingo-celebrate" role="status" aria-live="polite">
  <span aria-hidden="true">✦</span><strong>Bingo!</strong><span aria-hidden="true">✦</span>
  <small>Verified winning line</small>
 </div>:null;
}
