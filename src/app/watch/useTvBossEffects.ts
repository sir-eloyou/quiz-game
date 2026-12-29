"use client";
import {useEffect,useRef,useState} from "react";
import type {TvBoss} from "@/lib/tvAction";

const DEFEAT_MS=5000;
type Snapshot={hits:number;health:number};
export function useTvBossEffects(phase:string,action:TvBoss){
 const previous=useRef<Snapshot|null>(null),hitTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),defeatTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const [hit,setHit]=useState<number|null>(null),[defeat,setDefeat]=useState<number|null>(null),[sound,setSound]=useState(false);
 const audio=useRef<AudioContext|null>(null),enabled=useRef(false);
 const active=useRef(new Set<AudioBufferSourceNode>());
 const stop=()=>{for(const source of active.current){try{source.stop()}catch{}}active.current.clear()};
 function toggleSound(){
  if(enabled.current){enabled.current=false;setSound(false);stop();return}
  try{
   const context=audio.current??new AudioContext();audio.current=context;
   // Explicit spectator interaction only; never play the cue automatically
   // when the TV is opened, reconnected or unlocked by another device.
   enabled.current=true;setSound(true);
   void context.resume().catch(()=>{enabled.current=false;setSound(false)});
  }catch{enabled.current=false;setSound(false)}
 }
 function impact(bigbang=false){
  const context=audio.current;
  if(!enabled.current||!context||context.state!=="running"||document.hidden)return;
  // Original short non-musical impact/groan: filtered noise, not a song,
  // copyrighted sample, melody, or backing track.
  try{
   const duration=bigbang ? .86 : .42,n=Math.ceil(context.sampleRate*duration),buffer=context.createBuffer(1,n,context.sampleRate);
   const data=buffer.getChannelData(0);
   for(let i=0;i<n;i++){const t=i/n;data[i]=(Math.random()*2-1)*Math.pow(1-t,bigbang?1.5:2)*(0.72+0.28*Math.sin(2*Math.PI*(bigbang?16:22)*t));}
   const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
   const now=context.currentTime+(bigbang?1.3:0);filter.type="lowpass";filter.Q.value=.6;
   filter.frequency.setValueAtTime(bigbang?900:420,now);filter.frequency.exponentialRampToValueAtTime(bigbang?45:95,now+duration);
   gain.gain.setValueAtTime(bigbang ? .6 : .48,now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
   source.buffer=buffer;source.connect(filter).connect(gain).connect(context.destination);
   active.current.add(source);source.onended=()=>{active.current.delete(source);source.disconnect();filter.disconnect();gain.disconnect()};
   source.start(now);
  }catch{}
 }
 useEffect(()=>{
  const prior=previous.current;
  previous.current={hits:action.hits,health:action.health};
  // A new viewer or reconnect starts from the confirmed current baseline.
  if(!prior||!["reveal","finished"].includes(phase))return;
  const terminal=prior.health>0&&prior.hits<prior.health&&action.health>0&&action.hits>=action.health&&action.hits>prior.hits;
  if(action.hits>prior.hits&&action.roundHits>0){
   clearTimeout(hitTimer.current);setHit(action.hits);if(!terminal)impact();
   hitTimer.current=setTimeout(()=>setHit(null),650);
  }
  if(terminal){
   impact(true);
   clearTimeout(defeatTimer.current);setDefeat(action.hits);
   defeatTimer.current=setTimeout(()=>setDefeat(null),DEFEAT_MS);
  }
 },[phase,action.hits,action.health,action.roundHits]);
 useEffect(()=>{
  const hide=()=>{if(document.hidden)stop()};
  document.addEventListener("visibilitychange",hide);
  return()=>{clearTimeout(hitTimer.current);clearTimeout(defeatTimer.current);stop();enabled.current=false;void audio.current?.close().catch(()=>{});audio.current=null;document.removeEventListener("visibilitychange",hide)};
 },[]);
 return {hit,defeat,sound,toggleSound};
}
