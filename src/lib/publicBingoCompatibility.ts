"use client";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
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

