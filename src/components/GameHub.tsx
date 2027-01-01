"use client";

import {useEffect, useRef, useState} from "react";
import {CharacterPicker} from "./CharacterPicker";
import {FiveModeHome} from "./FiveModeHome";
import {HOME_GAME_MODES, homeGameMode, type HomeGameMode} from "@/lib/homeGameModes";
import {characterDefaultColor, characterName, freeHeroes, type CharacterId} from "@/lib/characters";
import {useDataSaver} from "@/lib/dataSaver";
import "./game-hub.css";

const scenes: Record<HomeGameMode, {name:string; art:string; hint:string}> = {
 classic:{name:"Classic",art:"classic",hint:"Answer questions and climb the podium."},
 racing:{name:"Racing",art:"race",hint:"Race ahead with correct answers."},
 boss:{name:"Boss Battle",art:"boss",hint:"Work together to defeat the monster."},
 tug:{name:"Tug of War",art:"tug",hint:"Pull the rope toward your team."},
 bingo:{name:"Bingo",art:"bingo",hint:"Mark your card and complete a line."},
};
type Stage = "browse" | "hero" | "mode" | "host";
type HeroChoice = CharacterId | "random";
const publicIds=freeHeroes.map(h=>h.id);
function safeHero(value:string|null):HeroChoice {
 return value && publicIds.includes(value as CharacterId) ? value as CharacterId : "random";
}
export function GameHub({account}:{account?:string}){
 const [stage,setStage]=useState<Stage>("browse");
 const [mode,setMode]=useState<HomeGameMode>("classic");
 const [hero,setHero]=useState<HeroChoice>("random");
 const [preview,setPreview]=useState<CharacterId>("fox");
 const title=useRef<HTMLHeadingElement>(null);
 const saver=useDataSaver();
 const first=useRef(true);
 useEffect(()=>{
  const p=new URLSearchParams(location.search);
  if(p.get("hub")==="mode"){
   const m=homeGameMode(p.get("mode"));
   if(m&&m!=="boss"){setMode(m);setHero(safeHero(p.get("hero")));setStage("mode");}
  }
 },[]);
 useEffect(()=>{if(first.current){first.current=false;return;} title.current?.focus({preventScroll:true});},[stage]);
 const current=HOME_GAME_MODES.find(m=>m.id===mode)!;
 const quizHref="/match?"+new URLSearchParams({flow:"home",mode,hero}).toString();
 function selectStage(s:Stage){setStage(s);}
 if(stage==="host") return <div className="cq-hub-host">
  <button type="button" className="cq-hub-back" onClick={()=>setStage("browse")}>← All games</button>
  <FiveModeHome account={account} initialMode={mode}/>
 </div>;
 return <section id="game-hub" className="cq-game-hub" aria-labelledby="cq-hub-title">
  <header className="cq-hub-header">
   <div><p className="cq-hub-kicker">Covenant Quest</p>
   <h2 id="cq-hub-title" ref={title} tabIndex={-1}>{stage==="browse"?"Choose a game":stage==="hero"?"Choose your hero":"Choose a game mode"}</h2>
   <p>{stage==="browse"?"Pick a style to see how it works.":stage==="hero"?"Pick a hero for this match.":"Confirm the game style before choosing a quiz."}</p></div>
  </header>
  {stage!=="browse"&&<nav className="cq-hub-steps" aria-label="Game setup progress">
   {["Choose Hero","Find a Game","Choose a Quiz"].map((s,i)=><span key={s} aria-current={(stage==="hero"?0:1)===i?"step":undefined}><b>{i+1}</b>{s}</span>)}
  </nav>}
  {(stage==="browse"||stage==="mode")&&<>
   <div className="cq-hub-grid" role="group" aria-label="Game styles">
    {HOME_GAME_MODES.map(m=><button key={m.id} type="button" className="cq-hub-card" aria-pressed={mode===m.id}
     onClick={()=>setMode(m.id)}>
      <img src={"/game-scenes/"+scenes[m.id].art+(saver?"-still":"")+".svg"} alt="" width={300} height={180}/>
      <span>{scenes[m.id].name}</span>
     </button>)}
   </div>
   <div className="cq-hub-detail">
    <div><strong>{scenes[mode].name}</strong><p>{scenes[mode].hint}</p>
    {!current.publicMatch&&<small>Host this mode with a quiz.</small>}</div>
    <div className="cq-hub-actions">
     {stage==="browse"&&<button type="button" className="cq-hub-secondary" onClick={()=>setStage("host")}>Host game</button>}
     {stage==="browse"&&current.publicMatch&&<button type="button" className="cq-hub-primary" onClick={()=>setStage("hero")}>Find Game →</button>}
     {stage==="mode"&&(current.publicMatch?<a className="cq-hub-primary" href={quizHref}>Choose a Quiz →</a>:
      <button type="button" className="cq-hub-secondary" onClick={()=>setMode("classic")}>Select a public mode</button>)}
    </div>
   </div>
  </>}
  {stage==="hero"&&<div className="cq-hub-hero">
   <button type="button" className="cq-hub-secondary" aria-pressed={hero==="random"} onClick={()=>setHero("random")}>✦ Random hero</button>
   <CharacterPicker compact matchIdentityOnly publicVariants allowedHeroIds={publicIds}
    value={{characterId:preview,color:characterDefaultColor(preview),item:"none"}}
    onChange={v=>{setPreview(v.characterId);setHero(v.characterId)}}/>
   <p role="status">Selected: <strong>{hero==="random"?"Random hero":characterName(hero)}</strong></p>
  </div>}
  {stage!=="browse"&&<footer className="cq-hub-footer">
   <button type="button" className="cq-hub-secondary" onClick={()=>selectStage(stage==="hero"?"browse":"hero")}>← Back</button>
   {stage==="hero"&&<button type="button" className="cq-hub-primary" onClick={()=>selectStage("mode")}>Next: Find a Game →</button>}
  </footer>}
 </section>;
}
