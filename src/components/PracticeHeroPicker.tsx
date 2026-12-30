"use client";
import {useEffect,useRef,useState} from "react";
import {CharacterPicker,HeroModel} from "./CharacterPicker";
import {characterDefaultColor,characterName,DEFAULT_LOOK,freeHeroes,type CharacterLook} from "@/lib/characters";
import {readLocalLook} from "@/lib/localLook";
import {heroPlay,type HeroPlayOptions} from "@/lib/heroJourney";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
const free=freeHeroes.map(h=>h.id);
const safeLocal=()=>{const look=readLocalLook();return look&&free.includes(look.characterId)?{characterId:look.characterId,color:look.color,item:"none" as const}:DEFAULT_LOOK};
export function usePracticeHero(account:string|undefined,enabled:boolean){
 const [look,setLook]=useState<CharacterLook>(DEFAULT_LOOK),[options,setOptions]=useState<HeroPlayOptions|null>(null),[loading,setLoading]=useState(false),[notice,setNotice]=useState("");
 const generation=useRef(0);
 useEffect(()=>{let active=true;generation.current++;setLook(safeLocal());setOptions(null);setNotice("");setLoading(false);
  if(!account||!enabled)return()=>{active=false};
  setLoading(true);void heroPlay(account,"read",{context:"solo"}).then(v=>{if(active){setOptions(v);setLook({characterId:v.selected,color:characterDefaultColor(v.selected),item:"none",rewards:Object.values(v.gear??{}).join(",")})}},()=>{if(active)setNotice("Main Hero unavailable. You can still practice with free heroes.")}).finally(()=>{if(active)setLoading(false)});
  const client=createBrowserSupabaseClient();const {data:{subscription}}=client.auth.onAuthStateChange((e,s)=>{if(e==="SIGNED_OUT"||(s?.user&&s.user.id!==account)){active=false;generation.current++;setLook(DEFAULT_LOOK);setOptions(null);setLoading(false);setNotice("");}});
  return()=>{active=false;subscription.unsubscribe()};
 },[account,enabled]);
 const choose=(v:CharacterLook)=>{setLook({characterId:v.characterId,color:characterDefaultColor(v.characterId),item:"none",...(options?{rewards:Object.values(options.gear??{}).join(",")}:{})});};
 const main=async()=>{if(!account||!options||loading||!options.eligible.includes(look.characterId))return;const epoch=generation.current;setLoading(true);setNotice("");
  try{const v=await heroPlay(account,"set_main",{context:"solo",hero:look.characterId});if(epoch===generation.current){setOptions(v);setNotice("Main Hero saved for future eligible games.");}}
  catch(e){if(epoch===generation.current)setNotice((e as Error).message)}
  finally{if(epoch===generation.current)setLoading(false)}
 };
 return {look,options,loading,notice,choose,main};
}
export function PracticeHeroPicker({state}:{state:ReturnType<typeof usePracticeHero>}){
 const [expanded,setExpanded]=useState(false),name=characterName(state.look.characterId);
 return <section className="rounded-2xl border border-white/15 bg-stage-900/60 p-3 mt-4" aria-label="Practice hero selection">
  <div className="flex items-center gap-3"><div style={{width:86,height:78,position:"relative",flex:"none"}}><HeroModel value={state.look}/></div><div className="min-w-0"><strong>{state.options?.mainHero===state.look.characterId?"Main Hero · ":"Practice hero · "}{name}</strong><p className="text-xs text-white/70">Temporary choice for this practice.</p><button type="button" className="min-h-10 text-sm underline" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"Close hero picker":"Change hero"}</button></div></div>
  {expanded&&<><CharacterPicker compact matchIdentityOnly allowedHeroIds={state.options?.eligible??free} value={state.look} onChange={state.choose}/>{state.options&&<button type="button" className="w-full min-h-11 rounded-xl border border-white/20 mt-3 p-2" onClick={()=>void state.main()} disabled={state.loading||state.look.characterId===state.options.mainHero}>Set as Main Hero</button>}</>}
  {state.notice&&<p role="status" className="text-xs">{state.notice}</p>}
 </section>
}
