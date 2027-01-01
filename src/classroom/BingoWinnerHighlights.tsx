"use client";
import {useEffect,useMemo,useState} from "react";
import {CharacterAvatar} from "@/components/CharacterAvatar";
import {db} from "./model";
import {spotlightLine} from "@/lib/bingoLineDisplay";
import {bingoWinnerQueue,validWinnerCards,type BingoWinnerCard,type HighlightPlayer} from "@/lib/bingoWinnerHighlights";
import "./bingo-winner-highlights.css";

export function BingoWinnerHighlights({players,code,spectator=false,local,practice=false}:{players:HighlightPlayer[];code?:string;spectator?:boolean;local?:BingoWinnerCard[];practice?:boolean}){
 const [remote,setRemote]=useState<BingoWinnerCard[]|null>(null);
 const [failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [ticket,setTicket]=useState("");
 const [index,setIndex]=useState(0),[playing,setPlaying]=useState(true);
 useEffect(()=>{
  if(!spectator)return;
  const read=()=>{const hash=location.hash.slice(1);setTicket(hash.startsWith("room:")?hash.slice(5):"")};
  read();window.addEventListener("hashchange",read);return()=>window.removeEventListener("hashchange",read);
 },[spectator]);
 useEffect(()=>{
  if(local!==undefined)return;
  if(!code&&!ticket)return;
  let active=true;setRemote(null);setFailed(false);
  void (async()=>{try{
   const {data,error}=await db().rpc("bingo_winner_highlights",{p_code:code??null,p_ticket:ticket||null}).abortSignal(AbortSignal.timeout(8000));
   if(active){if(error)setFailed(true);else if(data!==null)setRemote(validWinnerCards(data));else setFailed(true);}
  }catch{if(active)setFailed(true)}})();
  return()=>{active=false};
 },[code,ticket,local,attempt]);
 const winners=local??remote;
 const queue=useMemo(()=>winners===null?[]:bingoWinnerQueue(players,winners),[players,winners]);
 const safeIndex=Math.min(index,Math.max(0,queue.length-1)),entry=queue[safeIndex];
 useEffect(()=>{if(matchMedia("(prefers-reduced-motion: reduce)").matches)setPlaying(false)},[]);
 useEffect(()=>{
  if(!playing||queue.length<2||safeIndex>=queue.length-1)return;
  const timer=setTimeout(()=>{setIndex(i=>i+1);if(safeIndex+1>=queue.length-1)setPlaying(false)},6000);return()=>clearTimeout(timer);
 },[playing,safeIndex,queue.length]);
 if(failed)return <section className="cq-winner-highlights" aria-label="Winner highlights"><p role="status">Winner highlights unavailable.</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>Retry highlights</button></section>;
 if(!entry)return null;
 const card=entry.bingo,marked=new Set(card?.marked??[]),line=spotlightLine(card),p=entry.player;
 return <section className="cq-winner-highlights" aria-label="Winner highlights">
  <header><div><small>AFTER THE PODIUM</small><h2>Winner highlights</h2></div><span>{safeIndex+1} of {queue.length}</span></header>
  <div className="cq-winner-feature" key={p.name} data-bingo={!!card}>
   <div className="cq-winner-person"><small>{card?"VERIFIED BINGO":"SCORE HIGHLIGHT"}</small>
    <h3>{p.name}</h3><p>Rank {entry.rank} · {p.score.toLocaleString()} points</p>
    <div className="cq-winner-hero"><CharacterAvatar characterId={p.characterId} color={p.color} face={p.face} hair={p.hair} outfit={p.outfit} item={p.item} rewards={p.rewards} size={160} podiumFrame={entry.rank<=3?entry.rank:true} clip="Win" loop={false}/></div>
   </div>
   <div className="cq-winner-card"><h3>Winning Bingo card</h3>
    {card?<><div className="cq-winner-grid" aria-label="Verified winning Bingo card">
     {[..."BINGO"].map(l=><b key={l}>{l}</b>)}
     {card.card.map((n,i)=><span key={n} data-marked={marked.has(n)} data-line={line?.cells.includes(i)??false}>{n}</span>)}
    </div><small>Marked squares are from the verified draw.</small></>:<p>No completed Bingo card for this podium rank.</p>}
   </div>
   <div className="cq-winner-rewards"><h3>Earned rewards</h3>
    {practice?<p>Practice only. No coins or XP credited.</p>:card&&(card.coins!==null||card.xp!==null)?<>
     {card.coins!==null&&<strong>+{card.coins} coins</strong>}
     {card.xp!==null&&<strong>+{card.xp} XP</strong>}
    </>:<p>No verified Bingo bonus recorded.</p>}
   </div>
  </div>
  <nav aria-label="Winner highlight controls">
   <button type="button" onClick={()=>setIndex(Math.max(0,safeIndex-1))} disabled={safeIndex===0}>Previous</button>
   <button type="button" aria-pressed={playing} onClick={()=>setPlaying(v=>!v)}>{playing?"Pause":"Play"}</button>
   <button type="button" onClick={()=>{if(safeIndex===queue.length-1){setIndex(0);setPlaying(true)}else setIndex(safeIndex+1)}}>{safeIndex===queue.length-1?"Replay":"Next winner"}</button>
  </nav>
 </section>;
}
