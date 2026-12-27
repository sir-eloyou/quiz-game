"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { rpc } from "@/classroom/model";
import "./host-setup.css";
export const HOST_MODES = [
 {id:"classic",icon:"🎯",name:"Classic",description:"Standard scoring and leaderboard."},
 {id:"racing",icon:"🏁",name:"Racing Mode",description:"Race to the finish with power-ups."},
 {id:"boss",icon:"🐲",name:"Boss Battle",description:"Work together against the Crystal Titan."},
 {id:"tug",icon:"⚔",name:"Tug of War",description:"Team Blaze vs Team Tide."},
] as const;
type Mode=(typeof HOST_MODES)[number]["id"];
export function UnifiedHostSetup({quiz,classes}:{quiz:{id:string;title:string;count:number};classes:{id:string;name:string;count:number}[]}){
 const router=useRouter();
 const [mode,setMode]=useState<Mode>("classic"),[classId,setClassId]=useState(""),[teams,setTeams]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const inFlight=useRef(false);
 const selectedClass=classes.find(c=>c.id===classId);
 const group=mode==="tug"?2:mode==="boss"?0:teams;
 const info=HOST_MODES.find(x=>x.id===mode)!;
 async function create(){
   if(inFlight.current||quiz.count===0)return;
   inFlight.current=true;setBusy(true);setError("");
   try{
    const code=await rpc<string>("host_unified",{quizId:quiz.id,classId:classId||null,mode,teams:group});
    if(!/^\d{7}$/.test(code))throw Error("Could not obtain lobby code.");
    router.push("/room/"+code);
   }catch(e){setError((e as Error).message);inFlight.current=false;setBusy(false)}
 }
 return <main className="unified-host">
  <Link className="uh-back" href="/quizzes">← My quizzes</Link>
  <header className="uh-header"><div><small>HOST SETUP</small><h1>Play your way.</h1><p>The same quiz, four ways to play. Choose a mode, audience and grouping.</p></div><span className="uh-chip">ONE SAVED QUIZ</span></header>
  <div className="uh-quiz"><span aria-hidden>▤</span><div><strong>{quiz.title}</strong><small>{quiz.count} {quiz.count===1?"question":"questions"} · Saved quiz</small></div><Link href={"/quizzes/"+quiz.id}>Edit quiz ↗</Link></div>
  <div className="uh-grid">
    <section className="uh-card">
      <h2><span>1</span> Choose a play style</h2>
      <div className="uh-modes" role="group" aria-label="Play style">
      {HOST_MODES.map(x=><button key={x.id} type="button" disabled={busy} aria-pressed={mode===x.id} onClick={()=>{setMode(x.id);setTeams(0)}}><span className="uh-icon" aria-hidden>{x.icon}</span><strong>{x.name}</strong><small>{x.description}</small><span className="uh-check" aria-hidden>{mode===x.id?"✓":""}</span></button>)}
      </div>
    </section>
    <aside className="uh-summary uh-card"><small>SESSION SUMMARY</small><h2>{info.name}</h2><dl><div><dt>Quiz</dt><dd>{quiz.title}</dd></div><div><dt>Questions</dt><dd>{quiz.count}</dd></div><div><dt>Audience</dt><dd>{selectedClass?.name??"Guests · no class"}</dd></div><div><dt>Grouping</dt><dd>{mode==="tug"?"Team Blaze vs Team Tide":mode==="boss"?"Shared boss · individual scores":group?group+" teams":"Individual"}</dd></div></dl><p>{selectedClass?"Students join with their existing ID and PIN; results count toward the class gradebook.":"Guests join with the room code and nickname. No class grades or student rewards."}</p><button className="uh-create" type="button" onClick={create} disabled={busy||!quiz.count}>{busy?"Creating lobby…":"Create lobby →"}</button><small>Creates the waiting room only. You start the game when ready.</small>{error&&<p role="alert">{error}</p>}</aside>
    <section className="uh-card">
      <h2><span>2</span> Who will play?</h2>
      <label className="uh-radio"><input type="radio" name="audience" checked={!classId} disabled={busy} onChange={()=>setClassId("")}/><span><strong>Guest session · no class</strong><small>Join by room code and nickname</small></span></label>
      <label className="uh-select"><span>Class roster</span><select aria-label="Class roster" value={classId} disabled={busy} onChange={e=>setClassId(e.target.value)}><option value="">No class selected</option>{classes.map(c=><option key={c.id} value={c.id} disabled={!c.count}>{c.name} · {c.count} students</option>)}</select></label>
      {!classes.length&&<small>No active classes. Create a roster in <Link href="/classroom">Teacher desk</Link> or host for guests.</small>}
    </section>
    <section className="uh-card">
      <h2><span>3</span> Grouping</h2>
      {mode==="tug"?<div className="uh-fixed"><strong>Team Blaze vs Team Tide</strong><small>Two teams are required for Tug of War.</small></div>:mode==="boss"?<div className="uh-fixed"><strong>Shared boss · individual scores</strong><small>Everyone helps defeat the boss.</small></div>:<div className="uh-grouping" role="group" aria-label="Grouping">{[0,2,3,4].map(n=><button key={n} type="button" aria-pressed={teams===n} disabled={busy} onClick={()=>setTeams(n)}>{n===0?"Individual":n+" teams"}</button>)}</div>}
      <small>{group>0?"Players are assigned teams in join order; at least one player per team is needed.":"Each player's own score remains visible."}</small>
    </section>
  </div>
 </main>
}
