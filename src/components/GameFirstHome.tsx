"use client";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
import {GAME_MODES,GameModeCards,useBingoCompatible,type GameMode} from "./GameModeCards";
type Quiz={code:string;title:string;count:number;access:string};
export function GameFirstHome(){
 const [mode,setMode]=useState<GameMode|null>(null),[items,setItems]=useState<Quiz[]|null>(),[search,setSearch]=useState("");
 const compatible=useBingoCompatible((items??[]).map(q=>q.code),mode==="bingo");
 useEffect(()=>{
  if(!mode||items!==undefined)return;
  const c=new AbortController();
  void (async()=>{try{
   const {data,error}=await db().rpc("quest_access",{op:"library",args:{}}).abortSignal(c.signal);
   if(error||!Array.isArray(data))throw Error();
   if(!c.signal.aborted)setItems((data as Quiz[]).filter(q=>q.access==="public"));
  }catch{if(!c.signal.aborted)setItems(null)}})();
  return()=>c.abort();
 },[mode,items]);
 const title=GAME_MODES.find(m=>m.id===mode)?.title;
 const visible=(items??[]).filter(q=>(mode!=="bingo"||compatible.codes.has(q.code))&&q.title.toLowerCase().includes(search.toLowerCase().trim()));
 return <section className="game-first" aria-labelledby="game-first-title">
  <div className="game-first-heading"><div><h2 id="game-first-title">Choose your game</h2><p>Pick a game style, then a public quiz.</p></div><a href="/library">Browse quiz library →</a></div>
  <GameModeCards value={mode} onChange={m=>{setMode(m);setSearch("")}}/>
  {mode&&<section className="game-picker" aria-label={title+" public quizzes"}>
   <div className="game-first-heading"><div><h3>{title} · Public quizzes</h3><p>Choose a quiz to find other players.</p></div><button type="button" onClick={()=>setMode(null)}>← All games</button></div>
   <label>Search quizzes<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search public quizzes…"/></label>
   {items===undefined||mode==="bingo"&&compatible.status==="loading"?<p role="status">Loading compatible quizzes…</p>:
    items===null||mode==="bingo"&&compatible.status==="error"?<p role="alert">Quizzes are unavailable right now. <button type="button" onClick={()=>{setItems(undefined);setMode(null)}}>Try again</button></p>:
    visible.length?<div className="game-quiz-list">{visible.map(q=><article className="game-quiz-row" key={q.code}>
     <div><b>{q.title}</b><small>{q.count} questions</small></div>
     <a href={"/match?mode="+mode+"&quiz="+encodeURIComponent(q.code)}>Find match →</a>
    </article>)}</div>:<p>No compatible public quizzes found{mode==="bingo"?" for Bingo (at least 5 fully graded questions)":""}.</p>}
  </section>}
 </section>;
}
