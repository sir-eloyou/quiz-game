"use client";
import {useEffect,useRef,useState} from "react";
import {db} from "@/classroom/model";
import {playBingoSting} from "@/lib/sounds";
import {bingoProgressLetters,spotlightLine,type SpotlightCard} from "@/lib/bingoLineDisplay";
import "./bingo-signal.css";

type Signal={letters:string[];near:number;progress?:number};
const letters=[..."BINGO"];
export function BingoSignal({code,ticket,revision,local,localSpotlight}:{code?:string;ticket?:string;revision?:string;local?:Signal;localSpotlight?:SpotlightCard|null}){
 const [signal,setSignal]=useState<Signal|null>(null);
 const [remoteSpot,setRemoteSpot]=useState<SpotlightCard|null>(null);
 useEffect(()=>{setRemoteSpot(null)},[code,ticket,!!local]);
 useEffect(()=>{
  if(local||(!code&&!ticket))return;
  const controller=new AbortController();
  void (async()=>{try{const {data,error}=await db().rpc("bingo_spotlight",{p_code:code??null,p_ticket:ticket??null}).abortSignal(controller.signal);
   if(!controller.signal.aborted&&!error&&data&&Array.isArray(data.card)&&Array.isArray(data.marked))setRemoteSpot(data);
  }catch{/* The aggregate remains available if spotlight is not. */}})();
  return()=>controller.abort();
 },[code,ticket,revision,!!local]);
 useEffect(()=>{
  setSignal(null);
  if(local||(!code&&!ticket))return;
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
    else setSignal({letters:data.letters.filter((l:unknown)=>typeof l==="string"&&letters.includes(l)),near:Math.max(0,data.near),progress:typeof data.progress==="number"?Math.max(0,Math.min(100,data.progress)):undefined});
   }catch{if(!stopped&&!current.signal.aborted)setSignal(null)}
   if(!stopped&&!current.signal.aborted)timer=setTimeout(read,4000);
  }
  const visible=()=>{if(!document.hidden)void read();else{request?.abort();clearTimeout(timer);setSignal(null)}};
  void read();document.addEventListener("visibilitychange",visible);
  return()=>{stopped=true;request?.abort();clearTimeout(timer);document.removeEventListener("visibilitychange",visible)};
 },[code,ticket,revision,!!local]);
 const current=local??signal;
 const line=spotlightLine(localSpotlight!==undefined?localSpotlight:remoteSpot);
 const winning=current?.progress===100;
 // The room leader drives the meter; the random spotlight may show a different card.
 const progress=current?.progress??line?.percent;
 const lit=bingoProgressLetters(progress??0);
 return <div className="cq-bingo-signal" aria-label="Bingo proximity">
  <div className="cq-bingo-letters" aria-hidden="true">{letters.map((l,i)=><b key={l} data-near={lit[i]}>{l}</b>)}</div>
  {progress!==undefined&&<div className="cq-bingo-progress" role="progressbar" aria-label="Closest Bingo line" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{width:progress+"%"}}/></div>}
  <p role="status">{progress!==undefined&&<b>{winning?"Verified winning line":"Closest line"} · {progress}% · {progress/20} of 5 squares</b>}{progress!==undefined&&<br/>}{current&&current.near>0
    ? "Near Bingo · "+current.near+" "+(current.near===1?"player or team":"players or teams")+" one square away"
    : signal?"No near-Bingo line yet":"Bingo letters"}</p>
 </div>;
}
export function BingoCelebration({eventKey, sound, persist=true}:{eventKey?:string;sound:boolean;persist?:boolean}){
 const last=useRef("");const [active,setActive]=useState(false);
 useEffect(()=>{
  if(!eventKey){last.current="";setActive(false);return}
  if(last.current!==eventKey){
   last.current=eventKey;setActive(true);
   let seen=false;
   try{seen=persist&&sessionStorage.getItem("cq.bingo.celebrated."+eventKey)==="1";
     if(persist)sessionStorage.setItem("cq.bingo.celebrated."+eventKey,"1")}catch{}
   if(!seen&&sound)playBingoSting();
   if(seen){setActive(false);return}
  }
  const timer=setTimeout(()=>setActive(false),4000);
  return()=>clearTimeout(timer);
 },[eventKey,sound,persist]);
 return active?<div className="cq-bingo-celebrate" role="status" aria-live="polite">
  <span aria-hidden="true">✦</span><strong>Bingo!</strong><span aria-hidden="true">✦</span>
  <small>Verified winning line</small>
 </div>:null;
}
