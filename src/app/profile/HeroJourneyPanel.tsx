"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {HeroModel} from "@/components/CharacterPicker";
import {ShopItemThumbnail} from "@/components/ShopItemThumbnail";
import {heroJourney,outfitLook,type Journey} from "@/lib/heroJourney";
import {characterName} from "@/lib/characters";
import {SHOP_ITEMS} from "@/lib/shopCatalog";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
import {useHeroVoice} from "@/components/useHeroVoice";
export function useJourney(account:string){
 const [data,setData]=useState<Journey|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setData(null);setError("");
  void heroJourney(account).then(d=>{if(active)setData(d)},()=>{if(active)setError("Journey progress unavailable. Try again.")});
  const client=createBrowserSupabaseClient();const {data:{subscription}}=client.auth.onAuthStateChange((e,s)=>{if(e==="SIGNED_OUT"||(s?.user&&s.user.id!==account)){active=false;setData(null);setError("Sign in again to see your hero.");}});
  return()=>{active=false;subscription.unsubscribe()};
 },[account,retry]);
 return {data,error,refresh:()=>setRetry(n=>n+1)};
}
function Level({data}: {data:Journey}){
 const j=data.journey;const pct=Math.min(100,Math.max(0,(j.xp-(j.level-1)*200)/200*100));
 return <section className="hv-card hv-level"><div className="hv-level-row"><div className="hv-crest">{j.level}</div><div><span className="pf-tag">Journey level</span><h2>Level {j.level} · Explorer</h2><p>Play, learn and grow together.</p></div></div>
 <div className="hv-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{width:pct+"%"}}/></div><div className="hv-level-foot"><small>{j.xp.toLocaleString()} / {j.nextXp.toLocaleString()} journey XP</small><small>Level {j.level+1} →</small></div><p className="hv-small">Display-only XP summary. Class and public wallets stay separate.</p></section>
}
function Stats({data}:{data:Journey}){
 const j=data.journey;
 return <div className="hv-stats"><div><strong>{j.verifiedQuests}</strong><small>Verified quests</small></div><div><strong>{j.recentClassGraded?Math.round(j.recentClassCorrect/j.recentClassGraded*100)+"%":"—"}</strong><small>Recent class accuracy</small></div><div><strong>{j.achievements.length}</strong><small>Achievements</small></div></div>
}
function Achievements({data}:{data:Journey}){
 return <section className="hv-card"><div className="hv-card-title"><h3>Achievements</h3><span className="hv-gold-chip">{data.journey.achievements.length} earned</span></div>{data.journey.achievements.length?<div className="hv-achievements">{data.journey.achievements.map((a,i)=><div key={a}><span aria-hidden>{["✦","♜","⚡","◆","★","✧"][i%6]}</span><strong>{a}</strong></div>)}</div>:<p>Your verified achievements will appear after you earn rewards.</p>}</section>
}
function Busy({error,refresh}:{error:string;refresh:()=>void}){return error?<p role="alert">{error} <button className="pf-outline" onClick={refresh}>Try again</button></p>:<p role="status">Checking your private hero journey…</p>}
export function ProfileMainHero({account}:{account:string}){
 const state=useJourney(account),{data}=state;
 const value=outfitLook(data?.default??null),voice=useHeroVoice(value.characterId);
 if(!data)return <div className="hv-card"><Busy error={state.error} refresh={state.refresh}/><Link href="/profile/collection" className="pf-action">Open Hero Vault →</Link></div>;
 return <div className="hv-profile"><section className="hv-card hv-mainhero"><div className="hv-card-title"><div><span className="pf-tag">My Main Hero</span><h2>{characterName(value.characterId)}</h2><small>{data.default?"Equipped personal look":"Choose your permanent Main Hero in the Vault"}</small></div><span className="hv-gold-chip">✦ MAIN</span></div><div className="hv-stage"><HeroModel value={value} voice={voice.mouth} onTap={voice.status==="speaking"?voice.stop:voice.play}/></div>
 <div className="hv-gear">{["pet","hair","outfit","gear"].map(slot=>{const i=SHOP_ITEMS.find(x=>x.id===data.default?.gear[slot]);return <div key={slot}>{i?<><ShopItemThumbnail item={i}/><small>{i.title}</small></>:<><span aria-hidden>◇</span><small>{({pet:"Pet",hair:"Headwear",outfit:"Mantle",gear:"Effect"} as Record<string,string>)[slot]}</small></>}</div>})}</div>
 <Link className="pf-action" href="/profile/collection">Open Hero Vault →</Link></section><div className="hv-overview"><Level data={data}/><Stats data={data}/><Achievements data={data}/></div></div>
}
export function JourneyProgress({account}:{account:string}){
 const state=useJourney(account),data=state.data;
 if(!data)return <section className="hv-card"><Busy error={state.error} refresh={state.refresh}/></section>;
 return <div className="hv-progress"><div className="hv-progress-summary"><Level data={data}/><Stats data={data}/></div><section className="hv-card"><div className="hv-card-title"><h3>Class rewards</h3><span className="hv-private">Private</span></div><p>Each verified class retains its own XP and wallet.</p>
 {data.classes.length?data.classes.map(c=><div className="hv-source" key={c.linkId}><span className="hv-source-icon" aria-hidden>▣</span><div><strong>{c.label}</strong><small>{c.recentCompleted} recent graded quests</small></div><div><strong>{c.xp} XP</strong><small>{c.coins} coins</small></div></div>):<p>No verified classes. <Link href="/my-classes">Connect a class</Link> to view its rewards.</p>}
 <div className="hv-info">Class grades and rankings stay in <Link href="/my-classes">My Classes</Link>. Accuracy and class counts cover up to 100 recent graded sessions per active linked class.</div></section><section className="hv-card"><div className="hv-card-title"><h3>Public rewards</h3><span className="hv-private">Public source</span></div><p>Rewards earned in public Find Match games.</p><div className="hv-source"><span className="hv-source-icon" aria-hidden>◎</span><div><strong>Public matchmaking</strong><small>{data.public.rewardedMatches} rewarded matches</small></div><div><strong>{data.public.xp} XP</strong><small>{data.public.coins} coins</small></div></div>
 <div className="hv-info">Public coins remain separate. Public lifetime accuracy and non-rewarded matches are not included. <Link href="/public-rewards">Manage public wallet →</Link></div></section><div className="hv-progress-summary"><Achievements data={data}/></div></div>
}
