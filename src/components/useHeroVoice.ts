"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { heroLine } from "@/lib/heroLines";
import type { CharacterId } from "@/lib/characters";

type VoiceStatus="ready"|"speaking"|"muted"|"unavailable";
let fallbackEffects=true;
let active: {owner:symbol;token:symbol;utterance:SpeechSynthesisUtterance;timer?:ReturnType<typeof setTimeout>}|undefined;
function cancel(owner?:symbol){
  if(owner&&active?.owner!==owner)return;
  if(!active)return;
  clearTimeout(active.timer);active=undefined;
  try{window.speechSynthesis?.cancel()}catch{}
}
function flags(){
  try{return {effects:(localStorage.getItem("quiz-sound")??(fallbackEffects?"on":"off"))!=="off"}}catch{return {effects:fallbackEffects}}
}
export function useHeroVoice(id:CharacterId){
  const owner=useRef(Symbol("hero-voice"));
  const [settings,setSettings]=useState({effects:true});
  const [revealed,setRevealed]=useState<CharacterId|null>(null);
  const [status,setStatus]=useState<VoiceStatus>("ready");
  const line=heroLine(id);
  useEffect(()=>{
    const sync=(event?:Event)=>{
      if(event instanceof CustomEvent&&typeof event.detail?.effects==="boolean")fallbackEffects=event.detail.effects;
      const next=flags();setSettings(next);
      if(!next.effects){cancel(owner.current);setStatus("muted")}
    };
    const hide=()=>{if(document.hidden){cancel(owner.current);setStatus("ready")}};
    const leave=()=>cancel(owner.current);
    try{window.speechSynthesis?.getVoices()}catch{}
    sync();window.addEventListener("storage",sync);window.addEventListener("quiz-audio-settings",sync);
    document.addEventListener("visibilitychange",hide);window.addEventListener("pagehide",leave);
    const current=owner.current;
    return()=>{cancel(current);window.removeEventListener("storage",sync);window.removeEventListener("quiz-audio-settings",sync);document.removeEventListener("visibilitychange",hide);window.removeEventListener("pagehide",leave)}
  },[]);
  useEffect(()=>{
    setRevealed(null);setStatus(flags().effects?"ready":"muted");
    return()=>cancel(owner.current);
  },[id]);
  const play=useCallback(()=>{
    setRevealed(id);
    const f=flags();setSettings(f);
    cancel();
    if(!f.effects){setStatus("muted");return}
    if(document.hidden){setStatus("ready");return}
    try{
      const synth=window.speechSynthesis;
      if(!synth||typeof SpeechSynthesisUtterance==="undefined"){setStatus("unavailable");return}
      // Refresh browser voice discovery on every explicit tap. Prefer a local English
      // voice. If not yet enumerated or absent, the browser's default handles
      // this public scripture line; no app API, private data, or credentials.
      const voices=synth.getVoices().filter(v=>v.localService===true&&v.lang.toLowerCase().startsWith("en"));
      const v=voices.find(v=>v.lang.toLowerCase()==="en-us")??voices[0];
      const token=Symbol("utterance");
      const utterance=new SpeechSynthesisUtterance(line.text);if(v)utterance.voice=v;utterance.lang=v?.lang??"en-US";utterance.rate=.92;utterance.volume=.88;
      active={owner:owner.current,token,utterance};setStatus("speaking");
      const finish=(next:VoiceStatus)=>{if(active?.token===token){clearTimeout(active.timer);active=undefined;setStatus(next)}};
      utterance.onstart=()=>{if(active?.token===token)clearTimeout(active.timer)};
      utterance.onend=()=>finish("ready");utterance.onerror=()=>finish("unavailable");
      active.timer=setTimeout(()=>{if(active?.token===token){cancel(owner.current);setStatus("unavailable")}},5000);
      synth.resume?.();synth.speak(utterance);
    }catch{cancel(owner.current);setStatus("unavailable")}
  },[id,line.text]);
  const stop=useCallback(()=>{cancel(owner.current);setStatus("ready")},[]);
  return {line,play,stop,status,effects:settings.effects,revealed:revealed===id};
}
export type HeroVoice=ReturnType<typeof useHeroVoice>;
