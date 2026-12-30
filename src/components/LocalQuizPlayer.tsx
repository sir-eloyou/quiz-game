"use client";
import {PracticeDisplay} from "@/components/tv/Share";

import { useEffect, useRef, useState } from "react";
import { useQuizSounds } from "@/lib/sounds";
import { SoundToggle } from "./SoundToggle";
import { AnswerShape } from "./AnswerShape";
import QuestionGuide from "@/classroom/QuestionGuide";
import { RaceHero } from "./RaceHero";
import {RaceCameraControls,RaceRoad,useRaceCameraView,useRaceMotion,revealRaceRoad,raceRoadVisible} from "@/classroom/RaceCameraTrack";
import type { CharacterLook } from "@/lib/characters";
import { Monster } from "@/classroom/ArenaStage";
import "@/classroom/circuit.css";
import "@/classroom/arena.css";
import { DEFAULT_LOOK } from "@/lib/characters";
import {PracticeHeroPicker,usePracticeHero} from "./PracticeHeroPicker";
import { answerStyle } from "@/lib/answer";
import {
  advance, accuracy, bossStatus, currentTeam, questionIndex, start, styles, submit,
  tugStatus, usePower, validQuestions, type LocalGame, type LocalPower,
  type LocalQuestion, type PlayStyle,
} from "@/lib/local-play";

const labels:Record<PlayStyle,string>={classic:"Classic",racing:"Racing Mode",boss:"Boss Battle",tug:"Tug of War"};
const descriptions:Record<PlayStyle,string>={
 classic:"Answer questions at your own device. Standard scoring.",
 racing:"Move your hero along the track. Use each power once per game.",
 boss:"Defeat the Crystal Titan with at least 60% correct answers.",
 tug:"Blaze and Tide take turns on the same device. Each answers every question independently.",
};
const modeIcons:Record<PlayStyle,{path:string;color:string}>={
 classic:{path:"M7 4h10v16H7z M10 8h4m-4 4h4m-4 4h2",color:"#b8a6ff"},
 racing:{path:"m3 3 2 18M5 5q5-3 9 0t7 0v10q-3 3-7 0t-8 0",color:"#70e2ca"},
 boss:{path:"M12 2 3 7v5q0 6 9 10 9-4 9-10V7z M9 12l2 2 4-4",color:"#ffd37b"},
 tug:{path:"M3 12h18M6 8l-4 4 4 4m12-8 4 4-4 4M9 9l6 6m0-6-6 6",color:"#ff9dbb"},
};
const teamNames=["Team Blaze","Team Tide"];
const powerNames:Record<LocalPower,string>={double:"Double points",shield:"Streak shield",hint:"Remove wrong options"};
const primary="rounded-2xl bg-sun-400 px-5 py-3 font-display font-bold text-stage-900 disabled:opacity-50";
const secondary="rounded-2xl border border-white/25 px-4 py-3 font-bold text-white hover:bg-white/10 disabled:opacity-40";
const percent=(v:number)=>Math.round(v*100);

function LocalRaceTrack({game,total,look,onComplete,active}:{game:LocalGame;total:number;look:CharacterLook;onComplete:()=>void;active:boolean}){
 const track=useRef<HTMLElement>(null);
 useEffect(()=>{if(game.phase==="reveal")track.current?.scrollIntoView({block:"start",behavior:"instant"})},[game.phase,game.turn]);
 const [view,change]=useRaceCameraView();

 const hits=game.stats[0].hits,correct=game.phase==="reveal"&&game.submissions.at(-1)?.correct===true;
 const {ready,moving,phase}=useRaceMotion(String(game.turn)+":"+game.phase,game.phase==="reveal"?onComplete:undefined,active,()=>raceRoadVisible(track.current),correct);
 useEffect(()=>{if(active)revealRaceRoad(track.current)},[active,game.turn]);
 const from=(correct?Math.max(0,hits-1):hits)/Math.max(1,total),to=hits/Math.max(1,total);
 const position=ready?to:from,finish=game.turn===total-1&&game.phase!=="question",reached=finish&&hits===total;
 return <section ref={track} className="rounded-2xl bg-stage-800/70 border border-white/15 p-4" data-moving={moving} data-playback-state={phase} aria-label="Hero race">
  <div className="flex items-center justify-between gap-3"><b>Hero race</b><span>{hits}/{total} checkpoints</span></div>
  {finish&&<div className="race-finish-banner"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"><path d="M4 3h2v18H4zM7 4h14v11H7z"/><path fill="#25364d" d="M7 4h3.5v3.5H7zM14 4h3.5v3.5H14zM10.5 7.5H14V11h-3.5zM17.5 7.5H21V11h-3.5zM7 11h3.5v4H7zM14 11h3.5v4H14z"/></svg><div><strong>{reached&&ready&&!moving?"Finish reached":"Final lap"}</strong><small>{reached?"All checkpoints completed.":"Complete every checkpoint to cross the flag."}</small></div></div>}
  <RaceCameraControls view={view} change={change} focusName="your hero" focusPosition={position} leaderPosition={position}/>
  <RaceRoad name="Your hero" look={look} rank={0} local position={position} focusPosition={position} view={view} run={moving&&correct} finish={finish} reached={reached}/>
 </section>
}
export function LocalQuizPlayer({title,questions,onBack}:{title:string;questions:LocalQuestion[];onBack:()=>void}){
 const practiceHero=usePracticeHero(undefined,true);const look=practiceHero.look;
 const [mode,setMode]=useState<PlayStyle>("classic");
 const [game,setGame]=useState<LocalGame|null>(null);
 const [now,setNow]=useState(0);
 const [handoff,setHandoff]=useState(false);
 const [raceSettled,setRaceSettled]=useState<number|null>(null);
 const racePending=game?.mode==="racing"&&game.phase==="reveal"&&raceSettled!==game.turn;
 function begin(){
   const t=Date.now();setNow(t);setHandoff(false);setRaceSettled(null);setGame(start(mode,questions,t));
 }
 useEffect(()=>{
   if(!game||game.phase!=="question"||handoff)return;
   const timer=setInterval(()=>{const t=Date.now();setNow(t);setGame(g=>g&&g.phase==="question"&&t>=g.deadline?submit(g,questions,null,t):g)},200);
   return()=>clearInterval(timer);
 },[game?.phase,game?.turn,game?.deadline,handoff,questions]);
 function answer(i:number){setGame(g=>g?submit(g,questions,i,Date.now()):g)}
 function next(){
   if(!game||game.phase!=="reveal"||racePending)return;
   const t=Date.now();const nextGame=advance(game,questions,t);
   setNow(t);setHandoff(nextGame.mode==="tug"&&nextGame.phase==="question");setGame(nextGame);
 }
 function ready(){
   const t=Date.now();if(!game)return;
   const q=questions[questionIndex(game)];setNow(t);
   setGame({...game,deadline:t+Math.max(5,Math.min(120,q.timeLimit))*1000});setHandoff(false);
 }
 const q=game?questions[questionIndex(game)]:null;
 const last=game?.submissions.at(-1);
 const waitingForSecond=game?.mode==="tug"&&game.phase==="reveal"&&game.turn%2===0;
 const boss=game&&bossStatus(game,questions.length);
 const tug=game&&tugStatus(game);
 const race=game?.mode==="racing";
 const elapsed=game?Math.max(0,Math.ceil((game.deadline-now)/1000)):0;
 const audio=useQuizSounds();
 const {play}=audio;
 const phase=game?.phase;
 useEffect(()=>{
   if(handoff||waitingForSecond)return;
   if(phase==="question")void play("start");
   if(phase==="reveal")void play(last?.correct?"correct":"wrong");
   if(phase==="finished")void play("finish");
 },[phase,game?.turn,handoff,waitingForSecond,last?.correct,play]);
 useEffect(()=>{
   if(phase==="question"&&!handoff&&elapsed>0&&elapsed<=5)void play("tick");
 },[phase,handoff,elapsed,play]);
 return <section className="quest-local mx-auto w-full max-w-4xl space-y-5 pb-16 text-white" aria-label="Classic Quiz on this device">
   <div className="flex flex-wrap items-center justify-between gap-3">
     <div><p className="text-xs font-bold uppercase tracking-widest text-sun-400">Play on this device · No room required</p><h1 className="font-display text-3xl font-bold">{title.trim()||"Untitled quiz"}</h1></div>
     <SoundToggle audio={audio} urgency={1-elapsed/10}
       phase={!game||handoff||waitingForSecond||phase==="finished"?"off":phase==="question"?"question":"board"}/>
     <button type="button" className={secondary} onClick={()=>{if(!game||game.phase==="finished"||window.confirm("Leave this local game? Its current scores will be lost."))onBack()}}>← Back to editing</button>
   </div>
   {!game?<div className="rounded-3xl border border-white/10 bg-stage-800/70 p-5 sm:p-6">
     <h2 className="font-display text-2xl font-bold">Choose a play style</h2>
     <div role="group" aria-label="Play style" className="mt-4 grid gap-3 sm:grid-cols-2">
       {styles.map(m=><button type="button" key={m} aria-pressed={mode===m} className={"quest-mode-card rounded-2xl border p-4 text-left "+(mode===m?"border-sun-400 bg-white/10":"border-white/20 hover:bg-white/5")} onClick={()=>setMode(m)} style={{"--quest-mode-color":modeIcons[m].color} as React.CSSProperties}><svg className="quest-mode-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={modeIcons[m].path}/></svg><b className="block text-lg">{labels[m]}</b><span className="text-sm text-white/70">{descriptions[m]}</span></button>)}
     </div>
     <PracticeHeroPicker state={practiceHero}/><p className="mt-5 text-sm text-white/70">Uses your quiz questions on one device. No room code, simulated students, database results, or grades. Progress is not synced and resets on refresh.</p>
     {!validQuestions(questions)&&<p role="alert" className="mt-3 text-red-300">Complete each question, its choices, and one correct answer before playing.</p>}
     <button type="button" disabled={!validQuestions(questions)} onClick={begin} className={primary+" mt-5 w-full"}>Start {labels[mode]}</button>
   </div>:<div className="space-y-4">
     <div className="quest-score flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-stage-800/70 p-4"><strong>{labels[game.mode]}</strong><span>Question {questionIndex(game)+1} / {questions.length}</span>{game.mode!=="tug"&&<span>{game.stats[0].score} points · {game.stats[0].streak} streak</span>}</div>
     {race&&<LocalRaceTrack game={game} total={questions.length} look={look} active={!!racePending} onComplete={()=>setRaceSettled(game.turn)}/>}
     {game.mode==="boss"&&boss&&<div className="rounded-2xl border border-purple-300/40 bg-stage-800/70 p-4"><div className="flex items-center gap-4"><div className="w-28 shrink-0"><Monster down={boss.won} hit={!!last?.correct&&game.phase==="reveal"}/></div><div className="min-w-0 flex-1"><b className="text-xl">{boss.won?"Titan defeated!":"Crystal Titan"}</b><p>{boss.left} / {boss.hp} HP · One correct answer = one hit</p><div role="meter" aria-label="Titan health" aria-valuemin={0} aria-valuemax={boss.hp} aria-valuenow={boss.left} className="mt-2 h-4 rounded-full bg-black/30"><div className="h-full rounded-full bg-purple-400 transition-all motion-reduce:transition-none" style={{width:`${100*boss.left/boss.hp}%`}}/></div></div></div></div>}
     {game.mode==="tug"&&tug&&<section className="arena-pane rope-stage local-tug-stage" aria-label="Tug of War"><small>TUG OF WAR · BLAZE VS TIDE</small><div className="pull-field"><div className="pull-side text-red-300"><RaceHero look={look} rank={0} size={84} celebrate="Idle"/><b>Blaze</b><span>{percent(tug.rates[0])}%</span></div><div className="pull-side text-cyan-300"><RaceHero look={{...DEFAULT_LOOK,color:"teal"}} rank={1} size={84} celebrate="Idle"/><b>Tide</b><span>{percent(tug.rates[1])}%</span></div><div className="hemp" aria-hidden><div style={{left:`${50-35*(tug.rates[0]-tug.rates[1])}%`}}><i/></div></div></div><p className="text-sm text-white/70">Both teams answer each question before results are revealed.</p></section>}
     {game.phase==="finished"?<div className="quest-result rounded-3xl border border-white/20 bg-stage-800/70 p-6 text-center"><h2 className="font-display text-3xl font-bold">{game.mode==="boss"?(boss?.won?"Titan defeated!":"Time to practice again"):game.mode==="tug"?(tug?.winner==null?"It’s a draw!":teamNames[tug.winner]+" wins!"):"Quiz complete!"}</h2>{game.mode==="tug"?<p>{teamNames[0]} {game.stats[0].hits}/{game.stats[0].attempts} · {teamNames[1]} {game.stats[1].hits}/{game.stats[1].attempts}</p>:<p>Accuracy: {game.stats[0].hits}/{game.stats[0].attempts} · {percent(accuracy(game.stats[0]))}% · {game.stats[0].score} points</p>}<p className="mt-2 text-white/70">Local practice only. No grades submitted.</p><PracticeDisplay score={game.mode==="tug"?game.stats.map((v,i)=>teamNames[i]+" "+v.hits+"/"+v.attempts).join(" · "):game.stats[0].score+" points"}/><button type="button" onClick={()=>setGame(null)} className={primary+" mt-4"}>Play again / choose style</button></div>
     :handoff?<div className="rounded-3xl border border-white/20 bg-stage-800/70 p-6 text-center"><h2 className="text-2xl font-bold">Pass device to {teamNames[currentTeam(game)]}</h2><p className="mt-2 text-white/70">The timer starts once they are ready.</p><button className={primary+" mt-4"} type="button" onClick={ready}>Ready</button></div>
     :q&&<div className="quest-question rounded-3xl border border-white/15 bg-stage-800/70 p-5 sm:p-6">
       <div className="flex flex-wrap justify-between gap-2 qguide-anchor-row"><span className="qguide-label">{game.mode==="tug"?<strong>{teamNames[currentTeam(game)]}’s turn</strong>:<strong>Choose one answer</strong>}{game.phase==="question"&&<QuestionGuide key={game.turn} kind="Multiple choice" instant timed/>}</span>{game.phase==="question"&&<strong role="timer">{elapsed}s</strong>}</div>
       <h2 className="my-5 text-center font-display text-2xl font-bold break-words">{q.text}</h2>
       {race&&game.phase==="question"&&<div role="group" aria-label="Power-ups" className="mb-4 flex flex-wrap gap-2">{(["double","shield","hint"] as LocalPower[]).map(p=><button type="button" className={secondary} disabled={!!game.active||game.used.includes(p)||(p==="hint"&&q.options.length<3)} key={p} onClick={()=>setGame(g=>g?usePower(g,questions,p,Date.now()):g)}>{powerNames[p]}</button>)}</div>}
       {waitingForSecond?<p className="rounded-xl bg-white/10 p-4 text-center">Answer recorded. No answer or score is revealed until Tide has answered.</p>:<div className="grid gap-3 sm:grid-cols-2">{q.options.map((o,i)=>{const st=answerStyle(i);return <button type="button" key={i} disabled={game.phase!=="question"||game.eliminated.includes(i)} className={"relative flex min-h-16 items-center gap-3 rounded-2xl p-4 text-left font-bold break-words disabled:opacity-60 "+st.solid+" "+st.text+(game.phase==="reveal"&&o.isCorrect?" ring-4 ring-white":"")} onClick={()=>answer(i)}><AnswerShape shape={st.shape} className="h-7 w-7 shrink-0"/><span className="min-w-0 flex-1">{o.text}</span>{game.phase==="reveal"&&o.isCorrect&&<span>✓</span>}</button>})}</div>}
       {game.phase==="reveal"&&<div className="mt-5 text-center" role="status">{!waitingForSecond&&<p>{last?.selected==null?"Time’s up.":last.correct?"Correct!":"Not quite."} {game.mode==="tug"?"Both answers are recorded.":last?.points?"+ "+last.points+" points":""}</p>}{racePending&&<button className={secondary+" mt-3 mr-2"} type="button" onClick={()=>setRaceSettled(game.turn)}>Skip race animation</button>}<button type="button" className={primary+" mt-3"} disabled={racePending} onClick={next}>{waitingForSecond?"Pass to Tide":questionIndex(game)===questions.length-1?"Finish":"Next question"} →</button></div>}
     </div>}
     <button type="button" className={secondary+" w-full"} onClick={()=>{if(game.phase==="finished"||window.confirm("Restart and clear only this local game?"))setGame(null)}}>Restart / choose style</button>
   </div>}
 </section>;
}
