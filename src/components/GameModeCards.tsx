"use client";
import {useId,useEffect,useState} from "react";
import {db} from "@/classroom/model";
import "./game-mode-cards.css";

export const GAME_MODES=[
 {id:"classic",title:"Classic",description:"Score-based quiz"},
 {id:"racing",title:"Racing",description:"Fast-paced race"},
 {id:"tug",title:"Tug of War",description:"Team challenge"},
 {id:"bingo",title:"Scripture Bingo",description:"Complete a line"},
] as const;
export type GameMode=typeof GAME_MODES[number]["id"];
export function gameMode(v:string|null|undefined):GameMode|undefined{return GAME_MODES.find(m=>m.id===v)?.id}

export function GameArt({mode}:{mode:GameMode}){
 const id=useId().replace(/[^a-zA-Z0-9_-]/g,"");
 const palette={classic:["#59427f","#272746","#e8c5ff"],racing:["#215966","#1d304b","#85f1d7"],tug:["#704737","#39304b","#ffd38a"],bingo:["#594777","#262e4b","#ffe0a0"]}[mode];
 const fill="url(#"+id+")";
 return <svg className="game-card-art" viewBox="0 0 280 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs><linearGradient id={id} x2="1" y2="1"><stop stopColor={palette[0]}/><stop offset="1" stopColor={palette[1]}/></linearGradient></defs>
  <rect width="280" height="150" fill={fill}/>
  <ellipse cx="140" cy="124" rx="93" ry="9" fill="#11182c" opacity=".55"/>
  {[ [22,29],[50,90],[232,26],[254,91],[85,20],[208,112] ].map(([x,y])=><path key={x} d={`M${x} ${y-4}l2 4-2 4-2-4z`} fill={palette[2]} opacity=".85"/>)}
  {mode==="classic"&&<g transform="rotate(-9 140 75)">
   <rect x="87" y="30" width="114" height="94" rx="12" fill="#7656a7" stroke="#b99bff" strokeWidth="2"/>
   <rect x="81" y="24" width="114" height="94" rx="12" fill="#e6c9ee" stroke="#ffe6d0" strokeWidth="2"/>
   <rect x="91" y="35" width="94" height="70" rx="8" fill="#70519c"/>
   <text x="138" y="88" textAnchor="middle" fill="#fff2cc" fontFamily="system-ui" fontSize="54" fontWeight="900">?</text>
  </g>}
  {mode==="racing"&&<g strokeLinejoin="round" strokeLinecap="round">
   <path d="M28 134 94 71 177 65 250 134Z" fill="#1b2941" stroke="#4c7184" strokeWidth="2"/>
   <path d="M55 132 111 75M131 132 139 74M208 132 164 74" stroke="#9dbfc4" strokeWidth="2"/>
   <path d="M107 99 145 61 192 65 208 91 175 111 115 113Z" fill="#66d6c3" stroke="#b4ffe7" strokeWidth="2"/>
   <path d="M140 67Q165 49 190 65L180 82 148 85Z" fill="#315479" stroke="#9ff4df" strokeWidth="2"/>
   <path d="M51 82 77 54 73 73 95 48" fill="none" stroke="#ffe093" strokeWidth="5"/>
  </g>}
  {mode==="tug"&&<g strokeLinejoin="round" strokeLinecap="round">
   <path d="M36 78 85 49 104 62 86 107 52 116Z" fill="#684a42" stroke="#f5bd77" strokeWidth="2"/>
   <path d="M244 78 195 49 176 62 194 107 228 116Z" fill="#3c4979" stroke="#a8acff" strokeWidth="2"/>
   <path d="M47 98Q95 64 140 82T235 65" fill="none" stroke="#342338" strokeWidth="17"/>
   <path d="M47 94Q95 60 140 78T235 61" fill="none" stroke="#e3ad65" strokeWidth="13"/>
   {[[69,82],[87,75],[106,72],[127,75],[149,81],[171,82],[194,76],[215,68]].map(([x,y])=><path key={x} d={`M${x-4} ${y-6}l8 12`} stroke="#906139" strokeWidth="3"/>)}
   <circle cx="141" cy="79" r="12" fill="#f5bf64" stroke="#ffe7a5" strokeWidth="2"/>
  </g>}
  {mode==="bingo"&&<>
   <g transform="rotate(-8 125 74)">
    <rect x="63" y="22" width="126" height="108" rx="12" fill="#493468" stroke="#c5a7ff" strokeWidth="2"/>
    <rect x="68" y="26" width="116" height="100" rx="8" fill="#f2dbd7" stroke="#ffe8c4" strokeWidth="2"/>
    {[..."BINGO"].map((l,j)=><g key={l}><rect x={73+j*21} y="31" width="19" height="17" rx="3" fill="#695490"/><text x={82.5+j*21} y="44" fontSize="11" fontWeight="800" textAnchor="middle" fill="#fff0ba">{l}</text></g>)}
    {Array.from({length:20},(_,j)=><rect key={j} x={73+j%5*21} y={52+Math.floor(j/5)*17} width="18" height="14" rx="3" fill={[0,2,6,13].includes(j)?"#66cbb6":"#aa92ce"}/>)}
   </g>
   {[[211,97,"O","#d381df"],[232,117,"B","#62d7c5"],[197,123,"I","#f5bf64"]].map(([x,y,l,c])=><g key={l}><circle cx={Number(x)+2} cy={Number(y)+3} r="14" fill="#22223c"/><circle cx={x} cy={y} r="14" fill={String(c)} stroke="#fff0cd"/><text x={x} y={Number(y)+5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#26304a">{l}</text></g>)}
  </>}
 </svg>;
}
export function GameModeCards({value,onChange,disabled=false}:{value:GameMode|null;onChange:(v:GameMode)=>void;disabled?:boolean}){
 return <div className="game-mode-cards" role="group" aria-label="Choose game style">
  {GAME_MODES.map(m=><button key={m.id} type="button" className="game-mode-card" aria-pressed={value===m.id} disabled={disabled} onClick={()=>onChange(m.id)}>
   <GameArt mode={m.id}/><span className="game-mode-copy"><b>{m.title}</b><small>{m.description}</small></span>
  </button>)}
 </div>;
}

// Fail closed: do not offer incompatible quizzes if the review RPC is absent.
export function useBingoCompatible(codes:string[],enabled:boolean){
 const key=[...new Set(codes)].sort().join(",");
 const [result,setResult]=useState<{key:string;codes:Set<string>;status:"ready"|"error"}>();
 useEffect(()=>{
  if(!enabled||!key)return;
  const controller=new AbortController();
  void (async()=>{try{
   const all=key.split(","),valid:string[]=[];
   for(let i=0;i<all.length;i+=500){
    const {data,error}=await db().rpc("quest_bingo_compatible",{p_codes:all.slice(i,i+500)})
     .abortSignal(AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]));
    if(error||!Array.isArray(data))throw Error();
    valid.push(...data.filter((x:unknown):x is string=>typeof x==="string"&&all.includes(x)));
   }
   if(!controller.signal.aborted)setResult({key,codes:new Set(valid),status:"ready"});
  }catch{if(!controller.signal.aborted)setResult({key,codes:new Set(),status:"error"});}})();
  return()=>controller.abort();
 },[key,enabled]);
 if(!enabled||!key)return {codes:new Set<string>(),status:"ready" as const};
 return result?.key===key?result:{codes:new Set<string>(),status:"loading" as const};
}
