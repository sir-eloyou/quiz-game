"use client";
import {useSyncExternalStore} from "react";

const key="cq-data-saver-v1", changed="cq:data-saver";
let memory:boolean|undefined;
export function isDataSaverEnabled():boolean{
  if(typeof window==="undefined")return false;
  if(memory!==undefined)return memory;
  try{const v=localStorage.getItem(key);if(v==="on"||v==="off")return v==="on";}catch{}
  return !!(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
}
function subscribe(fn:()=>void){
  const storage=(e:StorageEvent)=>{if(e.key===key){memory=undefined;fn();}};
  window.addEventListener(changed,fn);window.addEventListener("storage",storage);
  return()=>{window.removeEventListener(changed,fn);window.removeEventListener("storage",storage);};
}
export function useDataSaver(){
  return useSyncExternalStore(subscribe,isDataSaverEnabled,()=>false);
}
export function setDataSaver(enabled:boolean){
  memory=enabled;
  try{localStorage.setItem(key,enabled?"on":"off");}catch{}
  window.dispatchEvent(new Event(changed));
}
