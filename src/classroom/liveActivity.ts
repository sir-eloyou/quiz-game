"use client";
import { useEffect, useState } from "react";
import { db } from "./model";

export type ActivityKind = "practice" | "duel" | "group";
export type ActivityCount = {
  code: string; online: number; waiting: number; joinGroup: boolean | null; joinMode: "classic" | "racing" | "tug" | null;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validActivityCount(value: unknown): value is ActivityCount {
  if (!value || typeof value !== "object") return false;
  const v=value as ActivityCount;
  return uuid.test(v.code) && Number.isInteger(v.online) && v.online>=0 &&
    Number.isInteger(v.waiting) && v.waiting>=0 && v.waiting<=v.online &&
    (v.joinGroup===null||typeof v.joinGroup==="boolean") &&
    (v.joinMode===null||v.joinMode==="classic"||v.joinMode==="racing"||v.joinMode==="tug");
}
async function activity(op: string,args: object) {
  const {data,error}=await db().rpc("quest_live_activity",{op,args}).abortSignal(AbortSignal.timeout(6500));
  if(error||data?.error)throw Error("Live activity unavailable");
  return data;
}
export function pulseActivity(kind: ActivityKind,token:string,code?:string) {
  if(!uuid.test(token)||document.hidden||!navigator.onLine)return Promise.resolve();
  return activity("pulse",{kind,token,...(code?{code}:{})}).catch(()=>undefined);
}
export function releaseActivity(kind: ActivityKind,token:string) {
  if(!uuid.test(token))return Promise.resolve();
  return activity("leave",{kind,token}).catch(()=>undefined);
}
export function usePracticePresence(publicCode: string | undefined) {
  useEffect(()=>{
    if(!publicCode||!uuid.test(publicCode))return;
    let token:string;try{token=crypto.randomUUID();}catch{return;}
    let timer:number|undefined, stopped=false;
    const stop=()=>{window.clearTimeout(timer);void releaseActivity("practice",token);};
    async function beat(){
      window.clearTimeout(timer);if(stopped||document.hidden||!navigator.onLine)return;
      await pulseActivity("practice",token,publicCode);
      if(!stopped&&!document.hidden)timer=window.setTimeout(beat,5500+Math.random()*650);
    }
    const visibility=()=>document.hidden?stop():void beat();
    window.addEventListener("pagehide",stop);window.addEventListener("offline",stop);window.addEventListener("online",visibility);
    document.addEventListener("visibilitychange",visibility);
    void beat();return()=>{stopped=true;stop();window.removeEventListener("pagehide",stop);window.removeEventListener("offline",stop);window.removeEventListener("online",visibility);document.removeEventListener("visibilitychange",visibility);};
  },[publicCode]);
}
export function useLiveCounts(codes: string[]) {
  const key=[...new Set(codes.filter(c=>uuid.test(c)))].slice(0,100).sort().join(",");
  const [state,set]=useState<{key:string;counts:Record<string,ActivityCount>;status:"loading"|"ready"|"unavailable"}>({key,counts:{},status:"loading"});
  useEffect(()=>{
    let stopped=false, timer:number|undefined, generation=0, running=false;
    const list=key?key.split(","):[];
    const clear=()=>{generation++;window.clearTimeout(timer);set({key,counts:{},status:"unavailable"});};
    async function poll() {
      if(stopped||running||!list.length||document.hidden||!navigator.onLine){if(!navigator.onLine)clear();return;}
      running=true;const id=++generation;
      try {
        const payload=await activity("snapshot",{codes:list});
        if(!Array.isArray(payload?.items))throw Error("Invalid counts");
        const safe:Record<string,ActivityCount>={};
        for(const item of payload.items) if(validActivityCount(item)&&list.includes(item.code))safe[item.code]=item;
        if(!stopped&&generation===id)set({key,counts:safe,status:"ready"});
      } catch { if(!stopped&&generation===id)set({key,counts:{},status:"unavailable"}); }
      finally {running=false;if(!stopped&&!document.hidden&&navigator.onLine)timer=window.setTimeout(poll,7500+Math.random()*1000);}
    }
    const wake=()=>{window.clearTimeout(timer);if(document.hidden||!navigator.onLine)clear();else void poll();};
    document.addEventListener("visibilitychange",wake);window.addEventListener("offline",wake);window.addEventListener("online",wake);
    void poll();return()=>{stopped=true;generation++;window.clearTimeout(timer);document.removeEventListener("visibilitychange",wake);window.removeEventListener("offline",wake);window.removeEventListener("online",wake);};
  },[key]);
  return state.key===key?state:{key,counts:{},status:"loading" as const};
}

type OwnMatch = {code:string;phase:string;players:number;otherReady:number};
const sessionKey="quest.duel.v1";
const terminal=new Set(["finished","cancelled","expired","unavailable"]);
export function useOwnWaiting(publicCodes: string[]) {
  const key=[...new Set(publicCodes)].sort().join(",");
  const [state,set]=useState<OwnMatch>();
  useEffect(()=>{
    let stop=false,timer:number|undefined,generation=0,running=false,lastPulse=0;
    const allowed=new Set(key.split(","));
    async function poll() {
      if(stop||running||document.hidden||!navigator.onLine)return;
      let stored:string|null;try{stored=sessionStorage.getItem(sessionKey);}catch{return;}
      if(!stored)return;
      const group=stored.startsWith("group:");const token=stored.replace(/^group:/,"");
      if(!uuid.test(token))return;
      running=true;const id=++generation;
      try{
        const {data,error}=await db().rpc(group?"quest_group":"quest_match",{op:"state",args:{token}}).abortSignal(AbortSignal.timeout(6500));
        if(stop||id!==generation)return;
        if(error||!data?.phase||data.error)throw Error("Unavailable");
        if(terminal.has(data.phase)){try{if(sessionStorage.getItem(sessionKey)===stored)sessionStorage.removeItem(sessionKey);}catch{};void releaseActivity(group?"group":"duel",token);set(undefined);return;}
        if(allowed.has(data.code)&&Array.isArray(data.players)){
          const players=data.players.length, otherReady=data.players.filter((p:{ready?:boolean},i:number)=>i!==data.seat&&p.ready===true).length;
          set({code:data.code,phase:data.phase,players,otherReady});
          if(Date.now()-lastPulse>4000){lastPulse=Date.now();void pulseActivity(group?"group":"duel",token);}
        } else set(undefined);
      } catch {if(!stop&&id===generation)set(undefined);}
      finally {running=false;if(!stop&&!document.hidden&&navigator.onLine)timer=window.setTimeout(poll,2000+Math.random()*350);}
    }
    function wake(){window.clearTimeout(timer);generation++;if(document.hidden||!navigator.onLine)set(undefined);else void poll();}
    document.addEventListener("visibilitychange",wake);window.addEventListener("online",wake);window.addEventListener("offline",wake);void poll();
    return()=>{stop=true;generation++;window.clearTimeout(timer);document.removeEventListener("visibilitychange",wake);window.removeEventListener("online",wake);window.removeEventListener("offline",wake);};
  },[key]);
  return state&&key.split(",").includes(state.code)?state:undefined;
}
