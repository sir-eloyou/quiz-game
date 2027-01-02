"use client";
import {useEffect,useRef,useState} from "react";
import {db} from "@/classroom/model";
import {HOME_GAME_MODES,homeHostHref,homeMatchSetupHref,type HomeGameMode} from "@/lib/homeGameModes";
import {useLiveCounts} from "@/classroom/liveActivity";
import {GameModeArt} from "./GameModeArt";
import "./five-mode-home.css";

type Entry={title:string;code:string;count:number;access:string;classId?:string;origin?:"desk"|"classic"};
type Mine={id:string;title:string;questions:{count:number}[]};
type ClassRow={id:string;name:string};
type Source="mine"|"class";
type Action="host"|"match";
const STEPS=["Play option","Game mode","Choose quiz"];

export function FiveModeHome({account,initialMode}:{account?:string;initialMode?:HomeGameMode}){
 const [step,setStep]=useState(initialMode?3:1);
 const [mode,setMode]=useState<HomeGameMode>(initialMode??"classic");
 const [action,setAction]=useState<Action>("host");
 const [source,setSource]=useState<Source>("mine");
 const [entries,setEntries]=useState<Entry[]|null>();
 const [classes,setClasses]=useState<ClassRow[]>([]);
 const [publicCodes,setPublicCodes]=useState<string[]|null>(null);
 const [publicUnavailable,setPublicUnavailable]=useState(false);
 const {counts,status}=useLiveCounts(publicCodes??[]);
 const activity=Object.values(counts).reduce((a,v)=>({online:a.online+v.online,waiting:a.waiting+v.waiting}),{online:0,waiting:0});
 const activityLabel=publicCodes===null?(publicUnavailable||entries===null?"Activity unavailable":"Checking activity…"):!publicCodes.length?"No public activity":status==="unavailable"?"Activity unavailable":status==="loading"?"Checking activity…":activity.online+" online · "+activity.waiting+" waiting";
 const [classId,setClassId]=useState("");
 const [search,setSearch]=useState("");
 const [attempt,retry]=useState(0);
 const heading=useRef<HTMLHeadingElement>(null),first=useRef(true);
 useEffect(()=>{if(first.current){first.current=false;return;}heading.current?.focus()},[step]);
 useEffect(()=>{
  const ctl=new AbortController();
  setPublicCodes(null);setPublicUnavailable(false);
  void (async()=>{try{
   const client=db();
   const library=await client.rpc("quest_access",{op:"library",args:{}}).abortSignal(ctl.signal);
   const rows=Array.isArray(library.data)?library.data as Entry[]:[];
   if(!ctl.signal.aborted){
    setPublicUnavailable(!!library.error||!Array.isArray(library.data));
    if(!library.error&&Array.isArray(library.data))setPublicCodes([...new Set(rows.filter(e=>e.access==="public").map(e=>e.code))].slice(0,100));
   }
   if(!account){if(!ctl.signal.aborted){setEntries([]);setClasses([]);}return;}
   let all=rows.filter(e=>e.access==="class");
   if(account){
    const [mine,groups]=await Promise.all([
     client.from("quizzes").select("id,title,questions(count)").eq("owner",account).abortSignal(ctl.signal),
     client.from("desk_docs").select("kind,data").eq("owner",account).in("kind",["class","quiz"]).abortSignal(ctl.signal)
    ]);
    if(mine.error||groups.error)throw Error();
    const docs=(groups.data??[]) as {kind:string;data:{id:string;title?:string;name?:string;questions?:unknown[];archived?:boolean}}[];
    const owned=new Map<string,Entry>();
    for(const q of (mine.data??[]) as Mine[]) owned.set(q.id,{code:q.id,title:q.title,count:q.questions?.[0]?.count??0,access:"mine",origin:"classic"});
    for(const {kind,data:q} of docs) if(kind==="quiz"&&!q.archived&&q.id&&q.title) {
     owned.set(q.id,{code:q.id,title:q.title,count:Array.isArray(q.questions)?q.questions.length:0,access:"mine",origin:"desk"});
    }
    all=[...all,...owned.values()];
    if(!ctl.signal.aborted)setClasses(docs.filter(x=>x.kind==="class"&&!x.data.archived).map(x=>({id:x.data.id,name:x.data.name??""})));
   }
   if(!ctl.signal.aborted)setEntries(all);
  }catch{if(!ctl.signal.aborted)setEntries(null)}})();
  return()=>ctl.abort();
 },[account,attempt]);
 const chosen=HOME_GAME_MODES.find(m=>m.id===mode)!;
 const modes=HOME_GAME_MODES.filter(m=>action==="host"||m.publicMatch);
 const visible=(entries??[]).filter(q=>
  (source==="mine"?q.access==="mine":q.access==="class"&&(!classId||q.classId===classId))&&
  q.title.toLowerCase().includes(search.trim().toLowerCase()));
 function selectAction(a:Action){
  setAction(a);setSource("mine");setSearch("");
  if(a==="match"&&!chosen.publicMatch)setMode("classic");
 }
 function href(q:Entry):string|undefined{
  if(q.access==="mine")return homeHostHref(q.code,mode)+(q.origin==="desk"?"&source=desk":"");
  if(q.access==="class")return "/library"+(q.classId?"?class="+encodeURIComponent(q.classId):"")+"#quiz="+encodeURIComponent(q.code);
 }
 return <section id="game-hub" className="five-hub" aria-labelledby="five-title">
  <header><div><p className="five-kicker">Covenant Quest</p><h2 id="five-title">Game hub</h2><p>Set up your game one step at a time.</p></div>
   </header>
  <nav className="five-steps" aria-label="Game setup steps">
   {STEPS.map((label,i)=><button key={label} type="button" disabled={i+1>step} aria-current={step===i+1?"step":undefined} onClick={()=>setStep(i+1)}>
    <span>{i+1}</span><b>{label}</b></button>)}
  </nav>
  <div className="five-panel">
   <h3 ref={heading} tabIndex={-1}>{step===1?"How do you want to play?":step===2?"Choose a game mode":"Choose a quiz"}</h3>
   <p className="five-sub">{step===1?"Pick one option to continue.":step===2?(action==="host"?"Select the game you want to host.":"Select a mode for public matchmaking."):"Choose the quiz for your selected game."}</p>
   {step===1&&<div className="five-actions" role="group" aria-label="Play option">
    {([{id:"host",title:"Host a game",desc:"Lead a game with your chosen quiz."},{id:"match",title:"Find a match",desc:"Join other players in a public match."}] as const).map(a=><button key={a.id} type="button" aria-pressed={action===a.id} onClick={()=>selectAction(a.id)}>
     <span className="five-action-icon" aria-hidden="true">{a.id==="host"?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="13" rx="3"/><path d="M8 21h8m-4-4v4M7 9h10m-10 4h6"/></svg>:<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M8 10l2 2 3-4"/></svg>}</span>
     <span><strong>{a.title}</strong><small>{a.desc}</small>{a.id==="match"&&<span className="five-live"><i aria-hidden="true"/>{activityLabel}</span>}</span>
     <i aria-hidden="true">{action===a.id?"✓":""}</i>
    </button>)}
   </div>}
   {step===2&&<div className="five-cards" role="group" aria-label="Game mode">
    {modes.map(m=><button key={m.id} type="button" aria-pressed={mode===m.id} onClick={()=>{setMode(m.id);setSearch("")}}>
     <div className={"five-art five-art-"+m.id}><GameModeArt mode={m.id}/></div>
     <span><strong>{m.name}</strong><small>{m.description}</small></span>
    </button>)}
   </div>}
   {step===3&&!account&&<p className="five-signin"><a href={"/login?next="+encodeURIComponent("/?hub=host&mode="+mode+"#game-hub")}>Sign in</a> to host your quizzes or open your classes.</p>}
   {step===3&&!!account&&<>
    <div className="five-summary"><span><b>{action==="host"?"Host a game":"Find a match"}</b> · {chosen.name}</span>
     <button type="button" onClick={()=>setStep(2)}>Change mode</button></div>
    <div className="five-sources" role="group" aria-label="Quiz source">
     {(["mine","class"] as const).map(s=><button key={s} type="button" aria-pressed={source===s} onClick={()=>{setSource(s);setSearch("")}}>{s==="mine"?"My quizzes":"Class"}</button>)}
    </div>
    {source==="class"&&<label>Class <select value={classId} onChange={e=>setClassId(e.target.value)}><option value="">All classes</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    <label className="five-search">Search quizzes<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by title"/></label>
    {entries===undefined?<p role="status">Loading quizzes…</p>:entries===null?<p role="alert">Could not load quizzes. <button type="button" onClick={()=>{setEntries(undefined);retry(a=>a+1)}}>Retry</button></p>:
     visible.length?<ul className="five-list">{visible.map(q=>{const link=href(q);return <li key={q.access+q.code}><div><strong>{q.title}</strong><small>{q.count} questions</small></div>{link&&q.count>0?<a href={link}>{q.access==="class"?"Open assignment":"Host"}</a>:<small>Choose one of your quizzes to host</small>}</li>})}</ul>:
     <p>No matching quizzes. <a href={account?"/classroom":"/login"}>{account?"Open teacher desk":"Sign in"}</a></p>}
   </>}
   <div className="five-footer">
    {step>1&&<button className="five-back" type="button" onClick={()=>setStep(step-1)}>Back</button>}
    {step===2&&action==="match"?<a className="five-next" href={homeMatchSetupHref(mode)}>Choose public quiz</a>:step<3&&<button className="five-next" type="button" onClick={()=>setStep(step+1)}>Continue</button>}
   </div>
  </div>
 </section>;
}
