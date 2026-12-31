"use client";
import {useEffect,useRef,useState} from "react";
import type {State} from "./model";
import {BingoCelebration} from "@/components/BingoSignal";
import "./bingo-stage.css";
const letters="BINGO";
const ball=(n:number)=>letters[Math.floor((n-1)/15)]+"-"+n;
export function BingoStage({s,send,busy=false,demo=false,roomCode,sound=false}:{demo?:boolean;s:State;send:(op:string)=>void;busy?:boolean;roomCode?:string;sound?:boolean}){
 const b=s.bingo;
 const practice=demo||(s.guest===true&&s.title==="Scripture Bingo · Demo");
 const latest=b?.seat?.drawn.at(-1)??null;
 const seen=useRef<number|null>(latest);
 const [fresh,setFresh]=useState<number|null>(null);
 useEffect(()=>{
  if(latest===seen.current)return;
  seen.current=latest;setFresh(latest);
  const timer=window.setTimeout(()=>setFresh(null),950);
  return ()=>window.clearTimeout(timer);
 },[latest]);
 if(!b)return null;
 const seat=b.seat,drawn=new Set(seat?.drawn||[]);
 const leaders=[...(b.leaders||[])].sort((a,c)=>c.points-a.points||c.correct-a.correct||a.name.localeCompare(c.name));
 const me=leaders.find(p=>p.id===s.mine);
 return <section className="bingo-stage" aria-label="Scripture Bingo">
  {s.host&&demo&&<>
   <BingoCelebration persist={false} sound={sound} eventKey={["reveal","finished"].includes(s.phase)&&b.winners.length?"demo:"+s.idx+":"+b.winners.length:undefined}/>
  </>}
  {s.host&&!demo&&roomCode&&<>
   <BingoCelebration sound={sound} eventKey={["reveal","finished"].includes(s.phase)&&b.winners.length?roomCode+":"+b.winners.length:undefined}/>
  </>}
  <div className="bingo-stage-head"><div><small>NUMBER DRAW · {practice?"DEMO":b.overtime?"OVERTIME "+b.cycle:"CLASSROOM"}</small><h2>Scripture Bingo</h2></div><span>{seat?seat.drawn.length+" drawn":"Host view"}</span></div>
  {b.sharedDraws&&<small>Shared draw · All cards mark every released number that appears on them.</small>}
  {seat&&s.phase==="lobby"&&!practice&&<small>After a reveal, an anonymous near-Bingo card may appear on Host and TV.</small>}
  {seat?<><p>{b.overtime&&practice?"Correct answers earn draws in overtime, without extra points.":"Correct answers earn quiz points."} Matching squares are marked automatically.</p>
   {seat.team!=null&&<p className="bingo-win">Team {seat.team+1} · Shared card</p>}
   {me&&<p className="bingo-win">Your score: {me.points} points · {me.correct} correct</p>}
   <div className="bingo-draw" role="status">Last number drawn <strong className="bingo-orb" data-pop={fresh!==null&&fresh===latest}>{latest!=null?ball(latest):"—"}</strong></div>
   <div className="bingo-cards">{seat.cards.map((card,ci)=><section key={ci} className="bingo-card" aria-label={"Bingo card "+(ci+1)}>
    <small>{seat.team!=null?"Team card":"Card "+(ci+1)}</small><div className="bingo-grid">
     {[...letters].map(l=><b className="bingo-letter" key={l}>{l}</b>)}
     {card.map((n,i)=><span key={i} data-marked={drawn.has(n)} data-burst={fresh===n&&drawn.has(n)} aria-label={n+(drawn.has(n)?", marked":"")}><b>{n}</b>{drawn.has(n)&&<small aria-hidden>✓</small>}{fresh===n&&<i className="bingo-sparks" aria-hidden><i/><i/><i/><i/></i>}</span>)}
    </div></section>)}</div>
   {seat.lastDraw==null&&s.phase==="reveal"&&<small>No new number this round.</small>}
   {seat.won&&<p className="bingo-win" role="status">Bingo! {practice?"You completed a line.":"Your line was verified by the server."}</p>}
   {seat.bonusAwarded&&<p className="bingo-win" role="status">+{b.winnerBonus} bonus coins credited.</p>}
   {b.casual&&b.teamCount===0&&s.phase==="lobby"&&<div className="bingo-extra">
    {seat.extraStatus==="reserved"?<><p>Extra card reserved. 5 Public Coins are charged only when the host starts.</p><button type="button" disabled={busy} onClick={()=>send("bingo_unreserve")}>Cancel reservation</button></>:
     b.canReserve?<><p>Optional third card · {b.extraCost} Public Coins at game start. No purchases after starting.</p><button type="button" disabled={busy} onClick={()=>send("bingo_reserve")}>Reserve extra card · {b.extraCost} coins</button></>:<small>Sign in to reserve an extra card. Your two free cards remain available.</small>}
   </div>}
   {seat.extraStatus==="declined"&&<p role="status">Extra card not purchased: insufficient Public Coins at start. Your free cards remain.</p>}
   {!!seat.drawn.length&&<small>Recent draws: {[...seat.drawn].reverse().slice(0,8).map(ball).join(" · ")}</small>}
  </>:<p>{b.teamCount?(b.sharedDraws||practice?"Each team shares one card. Any team with at least half correct unlocks one draw for everyone.":"Each team shares one card. At least half the team must answer correctly to draw."):practice?"Two fixed cards per player. A correct answer unlocks a shared draw.":b.sharedDraws?"Two fixed 5 × 5 cards per player. A correct answer unlocks one number for all cards.":"Players receive two fixed 5 × 5 cards. Correct answers trigger a personal server draw."} A row, column or diagonal wins.</p>}
  {s.phase!=="finished"&&!!b.winners.length&&<p className="bingo-win">Verified Bingo: {b.winners.join(" · ")}</p>}
  {practice&&b.overtime&&<p role="status">Bingo overtime · Repeated questions still earn draws. No extra points, grades or coins.</p>}
  {practice?<small>Practice only · {b.draws} draws · No grades, coins or rewards.</small>:<small>Winner bonus: {b.winnerBonus} coins per eligible participant. Tied winners each receive the full bonus; public rewards remain subject to limits.</small>}
  {s.host&&s.phase==="finished"&&b.canOvertime&&<button type="button" className="primary" disabled={busy} onClick={()=>send("bingo_ot_start")}>Start ungraded Bingo overtime</button>}
  {s.host&&b.overtime&&<button type="button" disabled={busy} onClick={()=>send("bingo_ot_finish")}>Finish without further overtime</button>}
  {b.overtime&&!practice&&<small>Overtime awards leaderboard points for correct answers, not classroom grades or coins.</small>}
 </section>;
}
