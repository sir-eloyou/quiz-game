"use client";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
import {CharacterAvatar} from "./CharacterAvatar";
import {isCharacterId,characterDefaultColor} from "@/lib/characters";
import {spotlightLine} from "@/lib/bingoLineDisplay";
import {playBingoSting} from "@/lib/sounds";
import {BingoWinnersPanel} from "./BingoWinnersPanel";
import "./bingo-winning-replay.css";

export type WinningCard={label:string;hero:string;card:number[];marked:number[];coins:number};
export function validWinningCards(value:unknown):WinningCard[] {
 if(!Array.isArray(value))return [];
 return value.filter((v):v is WinningCard=>{
  if(!v||typeof v!=="object")return false;
  return typeof v.label==="string"&&v.label.length<=60&&isCharacterId(v.hero)&&
   Array.isArray(v.card)&&v.card.length===25&&new Set(v.card).size===25&&
   v.card.every((n:unknown,i:number)=>typeof n==="number"&&Number.isInteger(n)&&n>Math.floor(i%5)*15&&n<=Math.floor(i%5)*15+15)&&
   Array.isArray(v.marked)&&v.marked.every((n:unknown)=>v.card.includes(n))&&
   Number.isInteger(v.coins)&&v.coins>=0&&spotlightLine(v)?.percent===100;
 });
}
export function BingoWinningReplay({code,ticket,local,sound=false,fallbackNames}:{code?:string;ticket?:string;local?:WinningCard[];sound?:boolean;fallbackNames?:string[]}){
 const [remote,setRemote]=useState<WinningCard[]>([]),[index,setIndex]=useState(0),[run,setRun]=useState(0),[hero,setHero]=useState(false);
 useEffect(()=>{
  setRemote([]);setIndex(0);
  if(local!==undefined||(!code&&!ticket))return;
  let active=true, timer:ReturnType<typeof setTimeout>|undefined, controller:AbortController|undefined;
  async function poll(){
   controller=new AbortController();
   try{
    const {data,error}=await db().rpc("bingo_winning_cards",{p_code:code??null,p_ticket:ticket??null})
     .abortSignal(AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]));
    if(active){const cards=error?[]:validWinningCards(data);
     setRemote(old=>JSON.stringify(old)===JSON.stringify(cards)?old:cards);}
   }catch{if(active)setRemote([]);}
   if(active&&ticket)timer=setTimeout(poll,3000);
  }
  void poll();
  return()=>{active=false;controller?.abort();clearTimeout(timer);};
 },[code,ticket,local!==undefined]);
 const cards=local!==undefined?validWinningCards(local):remote;
 const current=cards[index];
 const signature=JSON.stringify(current??null);
 useEffect(()=>{
  if(!current)return;
  setHero(false);
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reveal=setTimeout(()=>{setHero(true);if(sound)playBingoSting();},reduced?0:950);
  const advance=cards.length>1?setTimeout(()=>setIndex(i=>(i+1)%cards.length),reduced?4500:6000):undefined;
  return()=>{clearTimeout(reveal);clearTimeout(advance);};
 },[signature,index,run,cards.length,sound]);
 if(!current)return fallbackNames?<BingoWinnersPanel names={fallbackNames}/>:null;
 const characterId=isCharacterId(current.hero)?current.hero:"fox";
 const line=spotlightLine(current),marked=new Set(current.marked);
 return <section className="bingo-winning-replay" aria-label="Verified Bingo winning cards">
  <header><small>AFTER THE POINTS PODIUM</small><h2>Bingo winners</h2><p>Winner {index+1} of {cards.length}</p></header>
  <div className="bingo-replay-stage" key={index+":"+run} data-hero={hero}>
   <div className="bingo-replay-paper" aria-label="Winning Bingo card">
    <b className="bingo-replay-paper-title">BINGO</b>
    <div className="bingo-replay-grid">
     {[..."BINGO"].map(l=><strong key={l}>{l}</strong>)}
     {current.card.map((n,i)=><span key={i} data-marked={marked.has(n)} data-line={line?.cells.includes(i)}>{n}</span>)}
    </div>
   </div>
   {hero&&<div className="bingo-replay-hero"><CharacterAvatar characterId={characterId} color={characterDefaultColor(characterId)} size={132} clip="Win" loop={false}/><strong>{current.label}</strong><span>{current.coins?current.coins+" coins awarded":"Verified Bingo line"}</span></div>}
  </div>
  <div className="bingo-replay-controls">
   <button type="button" onClick={()=>setRun(n=>n+1)}>Replay card</button>
   {cards.length>1&&<button type="button" onClick={()=>setIndex(i=>(i+1)%cards.length)}>Next winner</button>}
  </div>
 </section>;
}

export function BingoShareWinningCards({code}:{code:string}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 async function change(enabled:boolean){
  setBusy(true);setNotice("");
  try{
   const {data,error}=await db().rpc("bingo_share_winners",{p_code:code,p_enabled:enabled})
    .abortSignal(AbortSignal.timeout(8000));
   if(error||data!==enabled)throw Error();
   setNotice(enabled?"Winning cards are shared with the current TV link.":"Winning-card sharing stopped.");
  }catch{setNotice(enabled?"Could not share. Create an active TV link first, then retry.":"Could not confirm sharing stopped. Disable the TV link if needed.");}
  finally{setBusy(false);}
 }
 return <div className="bingo-replay-controls" aria-label="TV winning card sharing">
  <button type="button" disabled={busy} onClick={()=>void change(true)}>Share winning cards on TV</button>
  <button type="button" disabled={busy} onClick={()=>void change(false)}>Stop sharing cards</button>
  <span role="status">{notice}</span>
 </div>;
}

export function BingoTvReplay({sound=false}:{sound?:boolean}){
 const [ticket,setTicket]=useState<string>();
 useEffect(()=>{
  const sync=()=>{const hash=location.hash;setTicket(/^#room:[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(hash)?hash.slice(6):undefined);};
  sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync);
 },[]);
 return ticket?<BingoWinningReplay ticket={ticket} sound={sound}/>:null;
}
