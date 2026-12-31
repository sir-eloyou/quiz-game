"use client";
import {BingoSignal} from "./BingoSignal";
import {spotlightLine} from "@/lib/bingoLineDisplay";
import "./public-bingo-board.css";
export type PublicBingoState={cards:number[][];drawn:number[];won:boolean;lastDraw:number|null;overtime:boolean;winners:number[]};
export function PublicBingoBoard({state,phase,players}:{state:PublicBingoState;phase:string;players:{name:string}[]}){
 const progress=Math.max(0,...state.cards.map(card=>spotlightLine({card,marked:state.drawn})?.percent??0));
 const marked=new Set(state.drawn);
 return <section className="public-bingo-board" aria-label="Your private Bingo cards">
  <header><div><small>PRIVATE CARDS</small><h2>Scripture Bingo</h2></div><b>{state.drawn.length} {state.drawn.length===1?"draw":"draws"}</b></header>
  <BingoSignal local={{letters:[],near:progress===80?1:0,progress}}/>
  <p>One correct answer unlocks a shared draw for everyone. Only correct answers earn points. Complete a row, column or diagonal to win Bingo.</p>
  {state.overtime&&<p role="status">Ungraded repeat round · draws only, no extra points or rewards.</p>}
  {phase==="reveal"&&state.lastDraw!==null&&<p className="public-bingo-draw" role="status">Drawn: <strong>{state.lastDraw}</strong></p>}
  <div className="public-bingo-cards">{state.cards.map((card,i)=><article key={i}>
   <small>Card {i+1}</small><div className="public-bingo-grid">
    {[..."BINGO"].map(l=><b key={l}>{l}</b>)}
    {card.map(n=><span key={n} data-marked={marked.has(n)} aria-label={n+(marked.has(n)?", marked":"")}>{n}</span>)}
   </div>
  </article>)}</div>
  {["reveal","finished"].includes(phase)&&state.winners.length>0&&<p role="status" className="public-bingo-win">Bingo! {state.winners.map(i=>players[i]?.name??"Player").join(" · ")}</p>}
  {phase==="finished"&&!state.winners.length&&<p role="status">No completed Bingo line after the repeat cycle. Final points are shown separately.</p>}
 </section>;
}

