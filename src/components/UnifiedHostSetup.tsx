"use client";
import { useState, useRef } from "react";
import { homeGameMode } from "@/lib/homeGameModes";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { rpc,issue,prepare,signImages,type Quiz } from "@/classroom/model";
import "./host-setup.css";
export const HOST_MODES = [
 {id:"classic",icon:"🎯",name:"Classic",description:"Standard scoring and leaderboard."},
 {id:"racing",icon:"🏁",name:"Racing Mode",description:"Race to the finish with power-ups."},
 {id:"boss",icon:"🐲",name:"Boss Battle",description:"Work together against the Crystal Titan."},
 {id:"tug",icon:"⚔",name:"Tug of War",description:"Team Blaze vs Team Tide."},
 {id:"bingo",icon:"▦",name:"Scripture Bingo",description:"Answer correctly to draw a number for your card."},
] as const;
type Mode=(typeof HOST_MODES)[number]["id"];
export function UnifiedHostSetup({quiz,classes,initialMode,deskQuiz}:{initialMode?:Mode;deskQuiz?:Quiz;quiz:{id:string;title:string;count:number};classes:{id:string;name:string;count:number}[]}){
 const router=useRouter();
 const [casual,setCasual]=useState(false);
 const [mode,setMode]=useState<Mode>(initialMode??"classic"),[classId,setClassId]=useState(()=>classes.find(c=>c.count>0)?.id??""),[teams,setTeams]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const inFlight=useRef(false);
 const [createdCode,setCreatedCode]=useState("");
 const selectedClass=classes.find(c=>c.id===classId);
 const group=mode==="tug"?2:mode==="boss"?0:teams;
 const info=HOST_MODES.find(x=>x.id===mode)!;
 async function create(){
   if(inFlight.current||quiz.count===0||createdCode)return;
   inFlight.current=true;setBusy(true);setError("");
   try{
    let code:string;
    if(deskQuiz){
     if(!classId)throw Error("Choose a class for a Teacher Desk quiz.");
     if(mode==="bingo")throw Error("Bingo is not available for this saved classroom quiz yet.");
     for(const [i,q] of deskQuiz.questions.entries()){const problem=issue(q);if(problem)throw Error("Question "+(i+1)+" · "+problem);}
     const copy=await signImages(deskQuiz);
     delete copy.studyGuide;
     copy.questions=(copy.shuffle?[...copy.questions].sort(()=>Math.random()-.5):copy.questions).map(q=>prepare(q,copy.mix));
     code=await rpc<string>("host",{classId,quiz:copy});
     if(!/^\d{7}$/.test(code))throw Error("Could not obtain lobby code.");
     // Keep the lobby recoverable if a subsequent mode-setting request fails.
     setCreatedCode(code);
     if(mode==="racing")await rpc("racing",{code,count:1});
     if(mode==="boss"||mode==="tug")await rpc("arena",{code,count:mode==="boss"?2:3});
     else if(group>0)await rpc("teams",{code,count:group});
    }else{
     code=await rpc<string>("host_unified",{quizId:quiz.id,classId:classId||null,mode,teams:group,bingoTeams:mode==="bingo"?teams:0,bingoCasual:mode==="bingo"&&casual});
    }
    if(!/^\d{7}$/.test(code))throw Error("Could not obtain lobby code.");
    router.push("/room/"+code);
   }catch(e){setError((e as Error).message);inFlight.current=false;setBusy(false)}
 }
 return <main className="unified-host">
  <Link className="uh-back" href="/classroom">← Teacher desk / Quizzes</Link>
  <header className="uh-header"><div><h1>Host setup</h1><p>Choose how to play the same saved quiz. No duplicate required.</p></div><span className="uh-chip">ONE SAVED QUIZ</span></header>
  <div className="uh-quiz"><span aria-hidden>▤</span><div><strong>{quiz.title}</strong><small>{quiz.count} {quiz.count===1?"question":"questions"} · Multiple choice · Saved quiz</small></div><Link href="/classroom">Change quiz ↗</Link></div>
  <div className="uh-grid">
    <section className="uh-card uh-play">
      <h2><span>1</span> Choose game mode</h2>
      <p className="uh-note">{deskQuiz?"Teacher Desk quiz · choose a class to host. Bingo is not available for this quiz format.":"One quiz, five ways to play."}</p>
      <div className="uh-modes" role="group" aria-label="Play style">
      {HOST_MODES.map(x=><button key={x.id} data-mode={x.id} type="button" disabled={busy||!!deskQuiz&&x.id==="bingo"} aria-pressed={mode===x.id} onClick={()=>{setMode(x.id);setTeams(0);setCasual(false)}}><strong>{x.name}</strong><small>{x.description}</small><span className="uh-check" aria-hidden>{mode===x.id?"✓":""}</span></button>)}
      </div>
      <section className="uh-group-card">
        <h2><span>2</span> Grouping</h2>
        {mode==="tug"?<div className="uh-fixed"><strong>Team Blaze vs Team Tide</strong><small>Two teams are required for Tug of War.</small></div>:mode==="boss"?<div className="uh-fixed"><strong>Shared boss · individual scores</strong><small>Everyone helps defeat the boss.</small></div>:<div className="uh-grouping" role="group" aria-label="Grouping">{[0,2,3,4].map(n=><button key={n} type="button" aria-pressed={teams===n} disabled={busy} onClick={()=>{setTeams(n);if(mode==="bingo"&&n>0)setCasual(false)}}>{n===0?"Individual":n+" teams"}</button>)}</div>}
        {mode==="bingo"&&<small>{teams?"One shared card per team. At least half must answer correctly to draw.":"Two fixed cards per player. Correct answers draw without repeats."} Verified winners receive a 50-coin bonus when eligible.</small>}
        <small>{group>0?"Players are assigned teams in join order; at least one player per team is needed.":"Each player's own score remains visible."}</small>
      </section>
    </section>
    <aside className="uh-summary uh-card">
      <h2><span>3</span> Participants</h2>
      {mode==="bingo"&&<label className="uh-radio"><input type="checkbox" checked={casual} disabled={busy||teams>0} onChange={e=>{setCasual(e.target.checked);if(e.target.checked)setClassId("")}}/><span><strong>Casual Bingo</strong><small>Individual only. No class grades. Signed-in players may reserve one extra card for 5 Public Coins.</small></span></label>}
      <label className="uh-radio"><input type="radio" name="audience" checked={!!classId} disabled={busy||!classes.some(c=>c.count>0)} onChange={()=>{setCasual(false);setClassId(classes.find(c=>c.count>0)?.id??"")}}/><span><strong>Use a class</strong><small>Roster-based results and gradebook.</small></span></label>
      <label className="uh-select"><span className="sr-only">Class roster</span><select aria-label="Class roster" value={classId} disabled={busy} onChange={e=>{setClassId(e.target.value);if(e.target.value)setCasual(false)}}><option value="">No class selected</option>{classes.map(c=><option key={c.id} value={c.id} disabled={!c.count}>{c.name} · {c.count} students</option>)}</select></label>
      {!classes.length&&<small>No active classes. Create a roster in <Link href="/classroom">Teacher desk</Link>{deskQuiz?".":" or host for guests."}</small>}
      <label className="uh-radio uh-guest"><input type="radio" name="audience" checked={!classId} disabled={busy||!!deskQuiz} onChange={()=>setClassId("")}/><span><strong>Guest / no class</strong><small>Open join code; no class grades or student rewards.</small></span></label>
      <div className="uh-divider"/>
      <h2>Session summary</h2>
      <dl><div><dt>Mode</dt><dd>{info.name}</dd></div><div><dt>Questions</dt><dd>{quiz.count}</dd></div><div><dt>Audience</dt><dd>{selectedClass?.name??"Guests · no class"}</dd></div><div><dt>Grouping</dt><dd>{mode==="bingo"?"Individual Bingo":mode==="tug"?"Team Blaze vs Team Tide":mode==="boss"?"Shared boss · individual scores":group?group+" teams":"Individual"}</dd></div></dl>
      <p>{casual?"Casual room · 2 free cards, up to 1 optional extra. The 5 Public Coins are charged only when the game starts.":selectedClass?"Students join with their existing ID and PIN; results count toward the class gradebook.":"Guests join with the room code and nickname. No class grades or student rewards."}</p>
      {createdCode&&!busy&&error?<Link className="uh-create" href={"/room/"+createdCode}>Open created lobby →</Link>:<button className="uh-create" type="button" onClick={create} disabled={busy||!quiz.count||!!deskQuiz&&(!classId||mode==="bingo")}>{busy?"Creating lobby…":"Create lobby →"}</button>}
      <small>Review setup first. No game starts yet.</small>{error&&<p role="alert">{error}</p>}
    </aside>
  </div>
 </main>
}
