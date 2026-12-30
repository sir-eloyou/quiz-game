"use client";
import {useEffect,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
import {guideForEdition} from "@/lib/comeFollowMeStudy";
type PublicEntry={code:string;title:string;access?:string};
export function useStudyGuideAvailability(entries:PublicEntry[]){
 const candidate=entries.filter(e=>(e.access??"public")==="public"),key=[...new Set(candidate.map(e=>e.code))].sort().join(",");
 const [result,setResult]=useState<{key:string;ids:string[]}>({key:"",ids:[]});
 useEffect(()=>{if(!key)return;let live=true;const controller=new AbortController();void (async()=>{const ids=key.split(","),found:string[]=[];try{for(let i=0;i<ids.length;i+=100){const {data,error}=await createBrowserSupabaseClient().rpc("quest_public_study_guides",{p_editions:ids.slice(i,i+100)}).abortSignal(controller.signal);if(error||!Array.isArray(data))return;found.push(...data.filter(v=>typeof v==="string"&&ids.includes(v)));}if(live)setResult({key,ids:found});}catch{}})();return()=>{live=false;controller.abort();}},[key]);
 const existing=new Set(result.key===key?result.ids:[]);for(const e of candidate)if(guideForEdition(e.code,e.title,e.access??"public"))existing.add(e.code);return existing;
}
