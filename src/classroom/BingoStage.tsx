"use client";
import {useEffect,useRef,useState} from "react";
import type {State} from "./model";
import {BingoSignal,BingoCelebration} from "@/components/BingoSignal";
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
   <BingoSignal local={b.signal??{letters:[],near:0}}/>
   <BingoCelebration persist={false} sound={sound} eventKey={["reveal","finished"].includes(s.phase)&&b.winners.length?"demo:"+s.idx+":"+b.winners.length:undefined}/>
  </>}
  {s.host&&!demo&&roomCode&&<>
   <BingoSignal code={roomCode} revision={s.phase+":"+s.idx}/>
   <BingoCelebration sound={sound} eventKey={["reveal","finished"].includes(s.phase)&&b.winners.length?roomCode+":"+b.winners.length:undefined}/>
  </>}
  <div className="bingo-stage-head"><div><small>NUMBER DRAW · {practice?"DEMO":b.overtime?"OVERTIME "+b.cycle:"CLASSROOM"}</small><h2>Scripture Bingo</h2></div><span>{seat?seat.drawn.length+" drawn":"Host view"}</span></div>
  {seat?<><p>Every correct answer earns quiz points, even when the number misses the card. Matching squares are marked automatically.</p>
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
  </>:<p>{b.teamCount?"Each team shares one card. At least half the team must answer correctly to draw.":practice?"Two fixed cards per player. Each correct answer earns a draw.":"Players receive two fixed 5 × 5 cards. Casual players may reserve one extra before starting. Correct answers trigger a server draw."} A row, column or diagonal wins.</p>}
  {!!b.winners.length&&<p className="bingo-win">Verified Bingo: {b.winners.join(" · ")}</p>}
  {practice?<small>Practice only · {b.draws} draws · No grades, coins or rewards.</small>:<small>Winner bonus: {b.winnerBonus} coins per eligible participant. Tied winners each receive the full bonus; public rewards remain subject to limits.</small>}
  {s.host&&s.phase==="finished"&&b.canOvertime&&<button type="button" className="primary" disabled={busy} onClick={()=>send("bingo_ot_start")}>Start ungraded Bingo overtime</button>}
  {s.host&&b.overtime&&<button type="button" disabled={busy} onClick={()=>send("bingo_ot_finish")}>Finish without further overtime</button>}
  {!!leaders.length&&<details key={demo?s.phase:"live"} className="bingo-leaders"><summary>Bingo leaderboard · points and correct answers</summary>
   <ol>{leaders.map(p=><li key={p.id}><b>{p.name}{p.id===s.mine?" (you)":""}</b><span>{p.points} pts · {p.correct} correct</span></li>)}</ol>
  </details>}
  {b.overtime&&<small>Overtime awards leaderboard points for correct answers, not classroom grades or coins.</small>}
 </section>;
}
