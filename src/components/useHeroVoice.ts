"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { heroLine } from "@/lib/heroLines";
import type { CharacterId } from "@/lib/characters";

type VoiceStatus="ready"|"speaking"|"muted"|"unavailable";
let fallbackVoice=true;
let fallbackEffects=true;
let active: {owner:symbol;token:symbol}|undefined;
function cancel(owner?:symbol){
  if(owner&&active?.owner!==owner)return;
  if(!active)return;
  active=undefined;
  try{window.speechSynthesis?.cancel()}catch{}
}
function flags(){
  try{return {voice: (localStorage.getItem("quiz-hero-voice")??(fallbackVoice?"on":"off"))!=="off",effects:(localStorage.getItem("quiz-sound")??(fallbackEffects?"on":"off"))!=="off"}}catch{return {voice:fallbackVoice,effects:fallbackEffects}}
}
export function useHeroVoice(id:CharacterId){
  const owner=useRef(Symbol("hero-voice"));
  const [settings,setSettings]=useState({voice:true,effects:true});
  const [revealed,setRevealed]=useState<CharacterId|null>(null);
  const [status,setStatus]=useState<VoiceStatus>("ready");
  const line=heroLine(id);
  useEffect(()=>{
    const sync=(event?:Event)=>{
      if(event instanceof CustomEvent&&typeof event.detail?.effects==="boolean")fallbackEffects=event.detail.effects;
      const next=flags();setSettings(next);
      if(!next.voice||!next.effects){cancel(owner.current);setStatus("muted")}
    };
    const hide=()=>{if(document.hidden){cancel(owner.current);setStatus("ready")}};
    const leave=()=>cancel(owner.current);
    sync();window.addEventListener("storage",sync);window.addEventListener("quiz-audio-settings",sync);
    document.addEventListener("visibilitychange",hide);window.addEventListener("pagehide",leave);
    const current=owner.current;
    return()=>{cancel(current);window.removeEventListener("storage",sync);window.removeEventListener("quiz-audio-settings",sync);document.removeEventListener("visibilitychange",hide);window.removeEventListener("pagehide",leave)}
  },[]);
  useEffect(()=>{
    setRevealed(null);setStatus(flags().voice&&flags().effects?"ready":"muted");
    return()=>cancel(owner.current);
  },[id]);
  const play=useCallback(()=>{
    setRevealed(id);
    const f=flags();setSettings(f);
    cancel();
    if(!f.voice||!f.effects){setStatus("muted");return}
    if(document.hidden){setStatus("ready");return}
    try{
      const synth=window.speechSynthesis;
      if(!synth||typeof SpeechSynthesisUtterance==="undefined"){setStatus("unavailable");return}
      // Never use a network voice. Make the local browser device the only speech engine.
      const voices=synth.getVoices().filter(v=>v.localService===true&&v.lang.toLowerCase().startsWith("en"));
      const v=voices.find(v=>v.lang.toLowerCase()==="en-us")??voices[0];
      if(!v){setStatus("unavailable");return}
      const token=Symbol("utterance");
      const utterance=new SpeechSynthesisUtterance(line.text);utterance.voice=v;utterance.lang=v.lang;utterance.rate=.92;utterance.volume=.88;
      active={owner:owner.current,token};setStatus("speaking");
      const finish=(next:VoiceStatus)=>{if(active?.token===token){active=undefined;setStatus(next)}};
      utterance.onend=()=>finish("ready");utterance.onerror=()=>finish("unavailable");
      synth.speak(utterance);
    }catch{cancel(owner.current);setStatus("unavailable")}
  },[id,line.text]);
  const toggle=useCallback(()=>{
    const f=flags();
    fallbackVoice=!f.voice;
    try{localStorage.setItem("quiz-hero-voice",f.voice?"off":"on")}catch{}
    if(f.voice){cancel(owner.current);setStatus("muted")}else setStatus(f.effects?"ready":"muted");
    setSettings({voice:!f.voice,effects:f.effects});
    window.dispatchEvent(new Event("quiz-audio-settings"));
  },[]);
  const stop=useCallback(()=>{cancel(owner.current);setStatus("ready")},[]);
  return {line,play,toggle,stop,status,voice:settings.voice,effects:settings.effects,revealed:revealed===id};
}
export type HeroVoice=ReturnType<typeof useHeroVoice>;
