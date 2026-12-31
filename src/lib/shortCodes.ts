"use client";
import {useEffect,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
export const SHORT_CODE=/^(?=.*[A-Z])(?=.*[2-9])[A-HJ-KM-NP-Z2-9]{6}$/;
export const LEGACY_ROOM=/^[0-9]{6,7}$/;
export const UUID_CODE=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function normalizeShort(value:string){return value.trim().replace(/[\s-]/g,"").toUpperCase()}
// Whole invite URLs can be pasted without navigating to a third-party site.
export function normalizeGameEntry(value:string){
 let input=value.trim();if(/^https?:\/\//i.test(input)){try{const url=new URL(input);if(url.pathname!=="/join")return "";input=url.searchParams.get("code")||"";}catch{return ""}}
 return normalizeShort(input);
}
export async function resolveShortCode(code:string,purpose:"quiz"|"game"|"history",signal?:AbortSignal):Promise<string>{
 const normalized=normalizeShort(code);if(!SHORT_CODE.test(normalized))throw Error("Check the code and try again.");
 const client=createBrowserSupabaseClient();
 const timeout=signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000);
 let response=await client.rpc("cq_resolve_short_code",{p_code:normalized,p_purpose:purpose}).abortSignal(timeout);
 // Public aliases keep their existing resolver; only link-only quizzes need
 // the stricter private resolver. It still enforces sign-in/guest permissions.
 if(purpose==="quiz"&&!response.error&&response.data===null)
  response=await client.rpc("cq_resolve_shared_quiz_code",{p_code:normalized}).abortSignal(timeout);
 const {data,error}=response;
 if(error||typeof data!=="string"||!(purpose==="quiz"?UUID_CODE.test(data):purpose==="history"?/^\d{7}$/.test(data):LEGACY_ROOM.test(data)))throw Error(purpose==="quiz"?"Code unavailable. Check the code or sign in and try again.":"Code unavailable. Check the code and try again.");
 return data;
}
export function useRoomShortCode(canonical:string,enabled:boolean){
 const [entry,set]=useState<{canonical:string;code:string}>();
 useEffect(()=>{if(!enabled||!LEGACY_ROOM.test(canonical))return;const a=new AbortController();
 void (async()=>{try{const {data,error}=await createBrowserSupabaseClient().rpc("cq_room_short_code",{p_room:canonical}).abortSignal(a.signal);if(!a.signal.aborted&&!error&&typeof data==="string"&&SHORT_CODE.test(data))set({canonical,code:data})}catch{}})();return()=>a.abort();},[canonical,enabled]);
 return enabled&&entry?.canonical===canonical?entry.code:"";
}
export function usePublicQuizShortCodes(ids:string[]){
 const key=[...new Set(ids.filter(v=>UUID_CODE.test(v)))].sort().join(",");
 const [data,set]=useState<{key:string;values:Record<string,string>}>();
 useEffect(()=>{if(!key)return;const a=new AbortController();const values:Record<string,string>={};
 void (async()=>{try{const all=key.split(",");for(let i=0;i<all.length;i+=100){const {data,error}=await createBrowserSupabaseClient().rpc("cq_public_quiz_codes",{p_editions:all.slice(i,i+100)}).abortSignal(a.signal);if(error||a.signal.aborted)return;if(data&&typeof data==="object")for(const [id,code] of Object.entries(data)){if(all.includes(id)&&typeof code==="string"&&SHORT_CODE.test(code))values[id]=code;}}if(!a.signal.aborted)set({key,values});}catch{}})();return()=>a.abort();},[key]);
 return data?.key===key?data.values:{};
}

// Private aliases are returned only to the signed-in owner by the server.
export function useOwnedShareShortCodes(ids:string[]){
 const key=[...new Set(ids.filter(v=>UUID_CODE.test(v)))].sort().join(",");
 const [data,set]=useState<{key:string;values:Record<string,string>}>();
 useEffect(()=>{if(!key)return;const a=new AbortController();const values:Record<string,string>={};
 void (async()=>{try{const all=key.split(",");for(let i=0;i<all.length;i+=100){
  const {data,error}=await createBrowserSupabaseClient().rpc("cq_owned_share_codes",{p_editions:all.slice(i,i+100)}).abortSignal(a.signal);
  if(error||a.signal.aborted)return;
  if(data&&typeof data==="object")for(const [id,code] of Object.entries(data))
   if(all.includes(id)&&typeof code==="string"&&SHORT_CODE.test(code))values[id]=code;
 }if(!a.signal.aborted)set({key,values});}catch{}})();return()=>a.abort();},[key]);
 return data?.key===key?data.values:{};
}
