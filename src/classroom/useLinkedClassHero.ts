"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {db} from "@/classroom/model";
import {linkedRewardsRpc} from "@/classroom/linkedRewards";
import type {RecordCard} from "@/classroom/Student";
import {isCharacterId,isCharacterColor,isCharacterItem,freeHeroes,type CharacterLook} from "@/lib/characters";
import {styleFor} from "@/classroom/Rewards";

export type LinkedHeroClass={id:string;className:string};
type Kind="guest"|"loading"|"none"|"choose"|"ready"|"error";
type State={account?:string;status:Kind;classes:LinkedHeroClass[];selected?:LinkedHeroClass;card?:RecordCard};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function safeClasses(value:unknown):LinkedHeroClass[]{
 if(!Array.isArray(value))throw Error("Invalid linked classes");
 const seen=new Set<string>();
 return value.filter((c):c is LinkedHeroClass=>!!c&&typeof c.id==="string"&&uuid.test(c.id)&&typeof c.className==="string"&&!seen.has(c.id)&&(seen.add(c.id),true)).map(c=>({id:c.id,className:c.className}));
}
export function equippedClassLook(card?:RecordCard):CharacterLook|undefined{
 if(!card)return;
 const look=card.look;
 if(!look||!isCharacterId(look.characterId)||!isCharacterColor(look.color)||!isCharacterItem(look.item)||!Array.isArray(card.unlocked)||!Number.isFinite(card.xp)||!card.gear||typeof card.gear!=="object")return;
 if(!freeHeroes.some(c=>c.id===look.characterId)&&!card.unlocked.includes(look.characterId))return;
 // Same equipped look and same earned reward renderer as the classroom card.
 return {...look,rewards:styleFor(card)};
}
export function useLinkedClassHero(account?:string){
 const [state,setState]=useState<State>({account,status:account?"loading":"guest",classes:[]});
 const sequence=useRef(0), activeAccount=useRef(account);activeAccount.current=account;
 const selectedRef=useRef<string|undefined>(undefined);
 const storeKey=account?"quest.class-hero-selected.v1."+account:undefined;
 const remember=useCallback((id?:string)=>{selectedRef.current=id;try{if(storeKey){if(id)sessionStorage.setItem(storeKey,id);else sessionStorage.removeItem(storeKey)}}catch{}},[storeKey]);
 const read=useCallback(async(classes:LinkedHeroClass[],selected:LinkedHeroClass,version:number)=>{
  try{
   const card=await linkedRewardsRpc("read",{linkId:selected.id});
   if(sequence.current!==version||activeAccount.current!==account)return;
   if(!card||!Array.isArray(card.unlocked)||typeof card.className!=="string"||card.className!==selected.className||!card.gear||typeof card.gear!=="object")throw Error("Class changed");
   setState({account,status:"ready",classes,selected,card});
  }catch{
   if(sequence.current===version&&activeAccount.current===account){remember(undefined);setState({account,status:"error",classes,selected});}
  }
 },[account,remember]);
 const refresh=useCallback(async()=>{
  const version=++sequence.current;
  if(!account){setState({account,status:"guest",classes:[]});return;}
  setState({account,status:"loading",classes:[]});
  try{
   const {data,error}=await db().rpc("quest_student_identity",{op:"mine",args:{}}).abortSignal(AbortSignal.timeout(6500));
   if(sequence.current!==version||activeAccount.current!==account)return;
   if(error||data?.error)throw Error("Linked class unavailable");
   const classes=safeClasses(data?.classes);
   if(!classes.length){remember(undefined);setState({account,status:"none",classes});return;}
   let saved=selectedRef.current;try{if(storeKey)saved=sessionStorage.getItem(storeKey)??undefined;}catch{}
   // The most recent explicit same-tab choice wins even when Back restores a cached older page.
   const selected=classes.length===1?classes[0]:classes.find(c=>c.id===saved);
   if(!selected){remember(undefined);setState({account,status:"choose",classes});return;}
   // Only a user-selected multi-class choice is remembered. A sole class is not consent to choose it if a new class appears later.
   remember(classes.length===1?undefined:selected.id);setState({account,status:"loading",classes,selected});
   await read(classes,selected,version);
  }catch{
   if(sequence.current===version&&activeAccount.current===account){remember(undefined);setState({account,status:"error",classes:[]});}
  }
 },[account,storeKey,read,remember]);
 useEffect(()=>{
  selectedRef.current=undefined;
  void refresh();
  if(!account)return;
  let last=Date.now();
  const onFocus=()=>{if(Date.now()-last>1500){last=Date.now();void refresh();}};
  const onPage=(event:PageTransitionEvent)=>{if(event.persisted){last=Date.now();void refresh();}};
  const onVisibility=()=>{if(document.visibilityState==="visible")onFocus();};
  const {data:{subscription}}=db().auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||(event==="SIGNED_IN"&&session?.user.id!==account)){sequence.current++;remember(undefined);setState({account,status:"guest",classes:[]});}
  });
  window.addEventListener("focus",onFocus);window.addEventListener("pageshow",onPage);document.addEventListener("visibilitychange",onVisibility);
  return()=>{sequence.current++;subscription.unsubscribe();window.removeEventListener("focus",onFocus);window.removeEventListener("pageshow",onPage);document.removeEventListener("visibilitychange",onVisibility);};
 },[account,refresh,remember]);
 const choose=useCallback((id:string)=>{
  const classes=state.account===account?state.classes:[];
  const selected=classes.find(c=>c.id===id);
  if(!account)return;
  const version=++sequence.current;
  if(!selected){remember(undefined);setState({account,status:"choose",classes});return;}
  remember(id);setState({account,status:"loading",classes,selected});void read(classes,selected,version);
 },[account,state,read,remember]);
 // A new SSR identity may never render another account's in-flight or previous state.
 const view=state.account===account?state:{account,status:account?"loading" as const:"guest" as const,classes:[]};
 return {...view,look:equippedClassLook(view.card),choose,refresh};
}
export type LinkedClassHeroState=ReturnType<typeof useLinkedClassHero>;
