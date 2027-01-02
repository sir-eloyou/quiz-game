"use client";

import {useEffect, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {DEFAULT_MATCH_NICKNAME, nicknameOkay, readHomeNickname, saveHomeNickname} from "@/lib/matchNickname";
import {CharacterPicker} from "./CharacterPicker";
import {GameArtwork} from "./GameArtwork";
import {FiveModeHome} from "./FiveModeHome";
import {HOME_GAME_MODES, homeGameMode, type HomeGameMode} from "@/lib/homeGameModes";
import {characterDefaultColor, characterName, freeHeroes, type CharacterId} from "@/lib/characters";
import {useDataSaver} from "@/lib/dataSaver";
import "./game-hub.css";

const scenes: Record<HomeGameMode, {name:string; art:string; hint:string; steps:readonly string[]}> = {
 classic:{name:"Classic",art:"classic",hint:"Answer questions and climb the podium.",
  steps:["Read each question and submit your answer.","Earn points for correct answers.","See the final podium and standings."]},
 racing:{name:"Racing",art:"race",hint:"Race ahead with correct answers.",
  steps:["Read each question before time runs out.","Correct answers move your racer forward.","Compare the finish and final standings."]},
 tug:{name:"Tug of War",art:"tug",hint:"Pull the rope toward your team.",
  steps:["Join Team Blaze or Team Tide.","Correct answers earn hits for your team.","The team with the stronger average pull wins."]},
 boss:{name:"Boss Battle",art:"boss",hint:"Work together to defeat the monster.",
  steps:["Answer the questions to help your group.","Correct answers reduce the boss’s health.","Keep going and review the final scores."]},
 bingo:{name:"Bingo",art:"bingo",hint:"Answer correctly to draw numbers for your card.",
  steps:["Check the numbers on your Bingo card.","Correct answers earn a number draw.","Complete a row, column or diagonal for Bingo."]},
};
type Stage = "browse" | "hero" | "host";
type HeroChoice = CharacterId | "random";
const publicIds=freeHeroes.map(h=>h.id);
function randomPublicHero(exclude?:CharacterId):CharacterId {
 const choices=publicIds.filter(id=>id!==exclude);
 return choices[Math.floor(Math.random()*choices.length)]??publicIds[0];
}
function safeHero(value:string|null):HeroChoice {
 return value && publicIds.includes(value as CharacterId) ? value as CharacterId : "random";
}
export function GameHub({account}:{account?:string}){
 const router=useRouter();
 const [presetQuiz,setPresetQuiz]=useState("");
 const [nickname,setNickname]=useState(DEFAULT_MATCH_NICKNAME);
 const [nicknameError,setNicknameError]=useState("");
 const [stage,setStage]=useState<Stage>("browse");
 const [mode,setMode]=useState<HomeGameMode>("classic");
 const [hero,setHero]=useState<HeroChoice>("random");
 const [preview,setPreview]=useState<CharacterId>("fox");
 const [randomPicked,setRandomPicked]=useState(true);
 function chooseRandom(){
  const next=randomPublicHero(preview);
  setPreview(next);setHero(next);setRandomPicked(true);
 }
 function enterHero(){
  if(hero==="random")chooseRandom();
  setStage("hero");
 }
 const hostBack=useRef<HTMLButtonElement>(null);
 const title=useRef<HTMLHeadingElement>(null);
 const first=useRef(true);
 const saver=useDataSaver();
 useEffect(()=>{
  const saved=readHomeNickname();
  if(saved)setNickname(saved);
  const p=new URLSearchParams(location.search);
  const m=homeGameMode(p.get("mode"));
  const preset=p.get("quiz")??"";
  if(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(preset))setPresetQuiz(preset);
  if(p.get("hub")==="host"&&m){setMode(m);setStage("host");return}
  if((p.get("hub")==="hero"||p.get("hub")==="mode")&&m){
   setMode(m);const restored=safeHero(p.get("hero"));
   if(p.get("hub")==="hero"&&m!=="boss"&&restored==="random"){
    const next=randomPublicHero();setHero(next);setPreview(next);setRandomPicked(true);
   }else{
    setHero(restored);if(restored!=="random"){setPreview(restored);setRandomPicked(false);}
   }
   if(p.get("hub")==="hero"&&m!=="boss")setStage("hero");
  }
 },[]);
 useEffect(()=>{if(first.current){first.current=false;return;}const target=title.current??hostBack.current;target?.focus({preventScroll:true});target?.scrollIntoView({block:"start"});},[stage]);
 const current=HOME_GAME_MODES.find(m=>m.id===mode)!;
 const quizHref="/match?"+new URLSearchParams({flow:"home",mode,hero,...(presetQuiz?{quiz:presetQuiz}:{})}).toString();
 function chooseQuiz(){
  if(!nicknameOkay(nickname)){
   setNicknameError("Use 2–20 letters, numbers, spaces, underscores or dashes. Avoid contact details.");
   return;
  }
  if(!saveHomeNickname(nickname)){
   setNicknameError("Enable tab storage to continue to the quiz.");
   return;
  }
  setNicknameError("");
  router.push(quizHref);
 }
 if(stage==="host")return <div className="cq-hub-host">
  <button ref={hostBack} type="button" className="cq-hub-back" onClick={()=>setStage("browse")}>← All games</button>
  <FiveModeHome account={account} initialMode={mode}/>
 </div>;
 return <section id="game-hub" className="cq-game-hub" aria-labelledby="cq-hub-title">
  <header className="cq-hub-header">
   {stage==="hero"&&<p className="cq-hub-kicker">{scenes[mode].name}</p>}
   <h2 id="cq-hub-title" ref={title} tabIndex={-1}>{stage==="browse"?"Choose a game":"Choose your hero"}</h2>

  </header>
  {stage==="browse"&&<div className="cq-hub-layout">
   <div className="cq-hub-grid" role="group" aria-label="Game styles">
    {HOME_GAME_MODES.map(m=><button key={m.id} type="button" className="cq-hub-card"
      aria-pressed={mode===m.id} aria-controls="cq-game-guide" onClick={()=>{setMode(m.id);document.getElementById("cq-game-guide")?.scrollIntoView({block:"nearest"})}}>
     <GameArtwork mode={m.id} still={saver}/>
     <span className="cq-card-caption"><b>{scenes[m.id].name}</b>{mode===m.id&&<i aria-hidden="true">✓</i>}</span>
    </button>)}
   </div>
   <section id="cq-game-guide" className="cq-hub-guide" aria-labelledby="cq-guide-title">
    <div className="cq-guide-content" aria-live="polite">
     <h3 id="cq-guide-title">{scenes[mode].name}</h3>
     <p className="cq-guide-summary">{scenes[mode].hint}</p>
     <details key={mode}>
      <summary>How to play</summary>
      <ol className="cq-guide-steps">
       {scenes[mode].steps.map((step,i)=><li key={step}><span aria-hidden="true">{i+1}</span><p>{step}</p></li>)}
      </ol>
     </details>
    </div>
    <div className="cq-hub-actions">
     <button type="button" className="cq-hub-secondary" onClick={()=>setStage("host")}>Host game</button>
     {current.publicMatch&&<button type="button" className="cq-hub-primary" onClick={enterHero}>Find Game →</button>}
     {!current.publicMatch&&<small>Host only</small>}
    </div>
   </section>
  </div>}
  {stage==="hero"&&<>
   <div className="cq-hub-hero">
    <div className="cq-hub-nickname">
     <label htmlFor="home-match-nickname">Nickname</label>
     <input id="home-match-nickname" value={nickname} maxLength={20} autoComplete="off"
      aria-invalid={!!nicknameError} aria-describedby="home-nickname-help"
      onChange={e=>{setNickname(e.target.value);setNicknameError("")}}/>
     <small id="home-nickname-help">Use a playful nickname, not your real name or contact details.</small>
     {nicknameError&&<p role="alert">{nicknameError}</p>}
    </div>
    <CharacterPicker compact matchIdentityOnly publicVariants allowedHeroIds={publicIds}
     onRandom={chooseRandom} randomSelected={randomPicked}
     value={{characterId:preview,color:characterDefaultColor(preview),item:"none"}}
     onChange={v=>{setPreview(v.characterId);setHero(v.characterId);setRandomPicked(false)}}/>
    <p role="status">Selected: <strong>{hero==="random"?"Random hero":characterName(hero)}</strong>{randomPicked&&hero!=="random"?" · Random pick":""}</p>
   </div>
   <footer className="cq-hub-footer">
    <button type="button" className="cq-hub-secondary" onClick={()=>setStage("browse")}>← All games</button>
    <button type="button" className="cq-hub-primary cq-hub-next" aria-label="Next: Choose a Quiz" onClick={chooseQuiz}>
     <span>Next: Quiz</span><svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>
    </button>
   </footer>
  </>}
 </section>;
}
