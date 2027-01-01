"use client";
import {useDataSaver} from "@/lib/dataSaver";
import type {HomeGameMode} from "@/lib/homeGameModes";
import "./game-scene-picker.css";

export const sceneModes:readonly HomeGameMode[]=["classic","racing","boss","tug","bingo"];
const scenes:Record<HomeGameMode,{name:string;art:string;hint:string}>={
 classic:{name:"Classic",art:"classic",hint:"Climb the podium"},
 racing:{name:"Racing",art:"race",hint:"Race to the finish"},
 boss:{name:"Boss Battle",art:"boss",hint:"Defeat the boss"},
 tug:{name:"Tug of War",art:"tug",hint:"Pull as a team"},
 bingo:{name:"Bingo",art:"bingo",hint:"Complete a line"},
};
export function GameScenePicker({current,onChoose,modes=sceneModes,disabled=false,label="Play style"}:{
 current:HomeGameMode;onChoose:(mode:HomeGameMode)=>void;modes?:readonly HomeGameMode[];disabled?:boolean;label?:string;
}){
 const saver=useDataSaver();
 return <div className="game-scene-picker" role="group" aria-label={label}>
  <div className="game-scene-grid">
   {modes.map(mode=>{
    const scene=scenes[mode];
    return <button key={mode} type="button" className="game-scene-card" aria-pressed={current===mode} disabled={disabled} onClick={()=>onChoose(mode)}>
     <img src={"/game-scenes/"+scene.art+(saver?"-still":"")+".svg"} alt="" width={300} height={180}/>
     <span>{scene.name}</span>
    </button>;
   })}
  </div>
  <p className="game-scene-hint">{scenes[current].hint}</p>
 </div>;
}
