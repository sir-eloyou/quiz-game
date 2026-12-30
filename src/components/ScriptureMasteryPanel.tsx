"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
import {SCRIPTURE_MASTERY_HEROES,masteryHero,type MasteryHeroId} from "@/lib/scriptureHeroes";
import {CharacterPicture} from "./CharacterPicture";
import {HeroModel} from "./CharacterPicker";
import "./scripture-mastery.css";
type Variant={sku:MasteryHeroId;cost:number;threshold:number;target:number;mastered:number;owned:boolean};
type Snapshot={coins:number;variants:Variant[];mainHero:MasteryHeroId|null};
function valid(data:unknown):data is Snapshot{
 if(!data||typeof data!=="object")return false;const d=data as Snapshot;
 return Number.isSafeInteger(d.coins)&&d.coins>=0&&Array.isArray(d.variants)&&d.variants.length===3&&new Set(d.variants.map(x=>x.sku)).size===3&&d.variants.every(v=>{const h=masteryHero(v.sku);return !!h&&h.cost===v.cost&&h.target===v.target&&h.threshold===v.threshold&&typeof v.owned==="boolean"&&Number.isSafeInteger(v.mastered)&&v.mastered>=0;})&&(d.mainHero===null||d.variants.some(v=>v.sku===d.mainHero&&v.owned));
}
export function ScriptureMasteryPanel({account}:{account:string}){
 const [snapshot,setSnapshot]=useState<Snapshot>(),[error,setError]=useState(""),[busy,setBusy]=useState(false),[pending,setPending]=useState<MasteryHeroId>(),[preview,setPreview]=useState<MasteryHeroId>(),[notice,setNotice]=useState("");
 const active=useRef(false),epoch=useRef(0),working=useRef(false);
 async function call(op:"read"|"unlock",sku?:MasteryHeroId){
  const client=createBrowserSupabaseClient();const {data:{user}}=await client.auth.getUser();if(!user||user.id!==account||user.is_anonymous)throw Error("Sign in again to see your Scripture Mastery.");
  const {data,error}=await client.rpc("quest_scripture_mastery",{op,args:op==="read"?{}:{sku,expectedAccount:account}});
  if(error||data?.error||!valid(data))throw Error(typeof data?.error==="string"?data.error:"Scripture Mastery unavailable. Try again.");
  return data;
 }
 async function read(){
  const request=++epoch.current;setError("");try{const d=await call("read");if(active.current&&epoch.current===request)setSnapshot(d);}catch(e){if(active.current&&epoch.current===request){setSnapshot(undefined);setError((e as Error).message);}}
 }
 useEffect(()=>{active.current=true;void read();const client=createBrowserSupabaseClient();const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||(session?.user&&session.user.id!==account)){active.current=false;epoch.current++;setSnapshot(undefined);setPending(undefined);setPreview(undefined);setNotice("");setError("Sign in again to see your Scripture Mastery.");}});return()=>{active.current=false;epoch.current++;subscription.unsubscribe();};},[account]);
 async function purchase(sku:MasteryHeroId){
  if(working.current||pending!==sku||!snapshot)return;
  const v=snapshot.variants.find(x=>x.sku===sku);if(!v||v.owned||snapshot.coins<v.cost||v.mastered<v.target)return;
  working.current=true;setBusy(true);setError("");setNotice("");const request=++epoch.current;
  try{const data=await call("unlock",sku);if(active.current&&epoch.current===request){setSnapshot(data);setPending(undefined);setNotice(masteryHero(sku)?.name+" unlocked. Your existing heroes are unchanged.");}}catch(e){if(active.current&&epoch.current===request)setError((e as Error).message);}finally{working.current=false;setBusy(false);}
 }
 async function setMain(sku:MasteryHeroId){
  if(working.current||!snapshot?.variants.some(v=>v.sku===sku&&v.owned))return;
  working.current=true;setBusy(true);setError("");setNotice("");const request=++epoch.current;
  try{const client=createBrowserSupabaseClient();const {data:{user}}=await client.auth.getUser();if(user?.id!==account||user.is_anonymous)throw Error("Sign in again to save your public Main Hero.");const {data,error}=await client.rpc("quest_hero_play",{op:"set_main",args:{context:"public",hero:sku,expectedAccount:account}});if(error||data?.error||data?.mainHero!==sku)throw Error("Could not set Public Main Hero.");const next=await call("read");if(active.current&&epoch.current===request){setSnapshot(next);setNotice("Public Main Hero saved. Personal and classroom heroes stay unchanged.");}}catch(e){if(active.current&&epoch.current===request)setError((e as Error).message);}finally{working.current=false;setBusy(false);}
 }
 return <section className="sm-panel" aria-label="Scripture Hero Achievements">
  <div className="sm-heading"><div><span className="sm-kicker">Public collection</span><h2>Scripture Hero Achievements</h2><p>Earn special cosmetic editions by learning and collecting public coins.</p></div><button type="button" disabled={busy} className="sm-secondary" onClick={()=>void read()}>Refresh</button></div>
  <aside className="sm-banner"><div><strong>Original scripture heroes stay free</strong><small>No loss of owned heroes, existing balance or classroom choices.</small></div>{snapshot&&<b>● {snapshot.coins} Public Coins</b>}</aside>
  {error&&<p role="alert" className="sm-error">{error}</p>}{notice&&<p role="status" className="sm-notice">{notice}</p>}
  {!snapshot&&!error?<p role="status">Checking your mastery…</p>:null}
  {snapshot&&<div className="sm-grid">{SCRIPTURE_MASTERY_HEROES.map(hero=>{
   const v=snapshot.variants.find(x=>x.sku===hero.id)!;const eligible=v.mastered>=v.target&&snapshot.coins>=v.cost;const missingCoins=Math.max(0,v.cost-snapshot.coins),missingMastery=Math.max(0,v.target-v.mastered);
   return <article key={hero.id} className={"sm-card "+hero.masteryTier.toLowerCase()}>
    <div className="sm-art"><span className="sm-tier">✦ {hero.masteryTier}</span>{preview===hero.id?<div className="sm-model"><HeroModel value={{characterId:hero.id,color:hero.defaultColor,item:"none"}}/></div>:<CharacterPicture characterId={hero.id}/>}<button className="sm-preview" disabled={busy} onClick={()=>setPreview(preview===hero.id?undefined:hero.id)}>{preview===hero.id?"Hide 3D":"Preview 3D"}</button></div>
    <div className="sm-body"><h3>{hero.name}</h3><p>Premium cosmetic edition · original remains free</p>
     {v.owned?<div className="sm-owned">✓ Owned {snapshot.mainHero===hero.id?"· Public Main Hero":""}</div>:<div className="sm-requirements"><div><span>Public coins</span><b>● {snapshot.coins}/{v.cost}</b></div><progress max={v.cost} value={Math.min(snapshot.coins,v.cost)} aria-label={hero.name+" coin progress"}/><div><span>Distinct mastered quizzes</span><b>{Math.min(v.mastered,v.target)}/{v.target}</b></div><progress max={v.target} value={Math.min(v.mastered,v.target)} aria-label={hero.name+" mastery progress"}/><p>Finish {v.target} distinct eligible scripture quizzes with at least {v.threshold}% graded accuracy each.</p></div>}
     {pending===hero.id?<div className="sm-confirm"><strong>Confirm unlock</strong><p>{snapshot.coins} → {snapshot.coins-v.cost} Public Coins. Permanent ownership; no class coins are spent.</p><div><button disabled={busy} className="sm-secondary" onClick={()=>setPending(undefined)}>Cancel</button><button disabled={busy||!eligible} onClick={()=>void purchase(hero.id)}>{busy?"Purchasing…":"Confirm · "+v.cost+" coins"}</button></div></div>:v.owned?<button disabled={busy||snapshot.mainHero===hero.id} onClick={()=>void setMain(hero.id)}>{snapshot.mainHero===hero.id?"Public Main Hero":"Set Public Main Hero"}</button>:eligible?<button disabled={busy||!!pending} onClick={()=>setPending(hero.id)}>Unlock for {v.cost} coins</button>:<p className="sm-locked">{missingCoins?"Earn "+missingCoins+" more coins":""}{missingCoins&&missingMastery?" + ":""}{missingMastery?(missingCoins?"master ":"Master ")+missingMastery+" more quiz"+(missingMastery===1?"":"zes"):""}</p>}
    </div>
   </article>;
  })}</div>}
  <aside className="sm-note"><strong>How mastery works:</strong> Verified public Scripture matches only. Replay to improve your best graded accuracy; each creator quiz counts once. Public coin rewards still follow the 7-day and 5-reward policy. Cosmetic editions never change score or gameplay power.</aside>
  <Link href="/library" className="sm-link">Explore scripture quizzes →</Link> <Link href="/match" className="sm-link">Find Match →</Link>
 </section>;
}
