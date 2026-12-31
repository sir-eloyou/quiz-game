"use client";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
import {HOME_GAME_MODES,homeHostHref,homeMatchHref,type HomeGameMode} from "@/lib/homeGameModes";
import {GameModeArt} from "./GameModeArt";
import "./five-mode-home.css";

type Entry={title:string;code:string;count:number;access:string;classId?:string};
type Mine={id:string;title:string;questions:{count:number}[]};
type ClassRow={id:string;name:string};
type Source="public"|"mine"|"class";
export function FiveModeHome({account}:{account?:string}){
 const [mode,setMode]=useState<HomeGameMode>("classic");
 const [action,setAction]=useState<"host"|"match">("host");
 const [source,setSource]=useState<Source>(account?"mine":"public");
 const [entries,setEntries]=useState<Entry[]|null>();
 const [classes,setClasses]=useState<ClassRow[]>([]);
 const [classId,setClassId]=useState("");
 const [search,setSearch]=useState("");
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  const ctl=new AbortController();
  void (async()=>{try{
   const client=db();
   const library=await client.rpc("quest_access",{op:"library",args:{}}).abortSignal(ctl.signal);
   if(library.error||!Array.isArray(library.data))throw Error();
   let all=(library.data as Entry[]).filter(e=>e.access==="public"||e.access==="class");
   if(account){
    const [mine,groups]=await Promise.all([
     client.from("quizzes").select("id,title,questions(count)").eq("owner",account).abortSignal(ctl.signal),
     client.from("desk_docs").select("data").eq("owner",account).eq("kind","class").abortSignal(ctl.signal)
    ]);
    if(mine.error||groups.error)throw Error();
    all=[...all.filter(e=>e.access==="public"||e.access==="class"),
      ...((mine.data??[]) as Mine[]).map(q=>({code:q.id,title:q.title,count:q.questions?.[0]?.count??0,access:"mine"}))];
    if(!ctl.signal.aborted)setClasses((groups.data??[]).map(x=>x.data as ClassRow & {archived?:boolean}).filter(x=>!x.archived));
   }
   if(!ctl.signal.aborted)setEntries(all);
  }catch{if(!ctl.signal.aborted)setEntries(null)}})();
  return()=>ctl.abort();
 },[account,attempt]);
 const chosen=HOME_GAME_MODES.find(m=>m.id===mode)!;
 function selectMode(m:HomeGameMode){
  setMode(m);setSearch("");
  if(action==="match"&&!HOME_GAME_MODES.find(x=>x.id===m)?.publicMatch){setAction("host");setSource(account?"mine":"public");}
 }
 function selectAction(a:"host"|"match"){
  setAction(a);setSource(a==="match"?"public":account?"mine":"public");setSearch("");
 }
 const visible=(entries??[]).filter(q=>
  (source==="public"?q.access==="public":source==="mine"?q.access==="mine":q.access==="class"&&(!classId||q.classId===classId)) &&
  q.title.toLowerCase().includes(search.trim().toLowerCase()));
 function href(q:Entry){
  if(action==="match")return homeMatchHref(q.code,mode);
  if(q.access==="mine")return homeHostHref(q.code,mode);
  if(q.access==="public"&&mode==="bingo"&&account)return "/bingo/host/"+encodeURIComponent(q.code);
  if(q.access==="class")return "/library"+(q.classId?"?class="+encodeURIComponent(q.classId):"")+"#quiz="+encodeURIComponent(q.code);
  return undefined;
 }
 return <section className="five-hub" aria-labelledby="five-title">
  <header><div><p className="five-kicker">Game hub</p><h2 id="five-title">Choose your game</h2><p>Pick a game style, then choose how to play.</p></div>
   <a className="five-join" href="/join">Join with code →</a></header>
  <div className="five-cards" role="group" aria-label="Game style">
   {HOME_GAME_MODES.map(m=><button key={m.id} type="button" aria-pressed={mode===m.id} onClick={()=>selectMode(m.id)}>
    <div className={"five-art five-art-"+m.id}><GameModeArt mode={m.id}/></div><span><strong>{m.name}</strong><small>{m.description}</small></span>
   </button>)}
  </div>
  <div className="five-panel">
   <div className="five-actions" role="group" aria-label="Play option">
    <button type="button" aria-pressed={action==="host"} onClick={()=>selectAction("host")}>Host game</button>
    <button type="button" aria-pressed={action==="match"} disabled={!chosen.publicMatch} onClick={()=>selectAction("match")}>Find match</button>
   </div>
   {!chosen.publicMatch&&<p className="five-note">Public matchmaking for {chosen.name} is not available here. Host a game instead.</p>}
   <h3>{chosen.name} · {action==="host"?"Choose a quiz to host":"Choose a public quiz"}</h3>
   <div className="five-sources" role="group" aria-label="Quiz source">
    {(["public","mine","class"] as const).filter(s=>action==="match"?s==="public":s==="public"||!!account).map(s=><button key={s} type="button" aria-pressed={source===s} onClick={()=>{setSource(s);setSearch("")}}>{s==="public"?"Public":s==="mine"?"My quizzes":"Class"}</button>)}
   </div>
   {source==="class"&&<label>Class <select value={classId} onChange={e=>setClassId(e.target.value)}><option value="">All classes</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
   <label className="five-search">Search quizzes<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by title"/></label>
   {entries===undefined?<p role="status">Loading quizzes…</p>:entries===null?<p role="alert">Could not load quizzes. <button onClick={()=>{setEntries(undefined);retry(a=>a+1)}}>Retry</button></p>:
    visible.length?<ul className="five-list">{visible.map(q=>{const link=href(q);return <li key={q.access+q.code}><div><strong>{q.title}</strong><small>{q.count} questions</small></div>{link&&q.count>0?<a href={link}>{action==="match"?"Find match":q.access==="class"?"Open assignment":"Host"} →</a>:<small>{q.access==="public"&&mode==="bingo"&&!account?"Sign in to host":"Choose one of your quizzes to host"}</small>}</li>})}</ul>:
    <p>No matching quizzes. <a href={account?"/classroom":"/login"}>{account?"Open teacher desk":"Sign in"}</a></p>}
  </div>
 </section>;
}
