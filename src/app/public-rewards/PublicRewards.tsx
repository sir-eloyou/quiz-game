"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {publicRewards,type PublicWallet} from "@/classroom/publicRewards";
import {db} from "@/classroom/model";
import {CHARACTERS,freeHeroes,heroCost,characterCategory,heroesForCategory,characterDefaultColor,type CharacterId} from "@/lib/characters";
import {CharacterPicture} from "@/components/CharacterPicture";
import {CharacterAvatar} from "@/components/CharacterAvatar";
import {HeroCategoryTabs} from "@/components/HeroCategoryTabs";
import type {HeroCategory} from "@/lib/scriptureHeroes";
export default function PublicRewards(){
 const [wallet,setWallet]=useState<PublicWallet>(),[loading,load]=useState(true),[busy,setBusy]=useState(false),[category,setCategory]=useState<HeroCategory>("Classic"),[selected,select]=useState<CharacterId>(),[error,warn]=useState(""),[message,tell]=useState("");
 useEffect(()=>{let active=true;publicRewards("read").then(w=>{if(active)setWallet(w)}).catch(e=>{if(active)warn(e.message)}).finally(()=>{if(active)load(false)});const {data:{subscription}}=db().auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT"&&active){active=false;setWallet(undefined);select(undefined);warn("Sign in to open public rewards.");}});return()=>{active=false;subscription.unsubscribe()}},[]);
 const owns=(id:CharacterId)=>freeHeroes.some(x=>x.id===id)||!!wallet?.unlocked.includes(id);
 const hero=CHARACTERS.find(x=>x.id===selected),locked=hero?!owns(hero.id):false,active=wallet?.equipped===selected;
 async function apply(){if(!hero||busy||!wallet||active)return;setBusy(true);warn("");try{const result=await publicRewards(locked?"unlock":"equip",{heroId:hero.id});setWallet(result);tell(hero.name+(locked?" unlocked and equipped.":" equipped."));select(undefined);}catch(e){warn((e as Error).message);}finally{setBusy(false);}}
 return <main className="public-rewards-page">
 <Link className="pr-back" href="/profile">← My profile</Link>
 <section className="pr-banner"><span className="pr-kicker">PUBLIC FIND MATCH</span><h1>Public Rewards</h1><p>Earn a separate wallet in public matchmaking. Your class coins, grades, heroes and inventory are never transferred.</p>
 {loading?<p role="status">Loading your public wallet…</p>:wallet?<><div className="pr-metrics"><div><span>Public XP</span><b>{wallet.xp.toLocaleString()}</b></div><div><span>Public Coins</span><b className="gold">● {wallet.coins.toLocaleString()}</b></div><div><span>Rewards today</span><b>{wallet.dailyEarned} / {wallet.dailyCap}</b></div></div><progress aria-label="Daily public rewards" max={wallet.dailyCap} value={wallet.dailyEarned}/></>:<p role="alert">{error||"Public wallet unavailable."}</p>}
 <Link href="/match" className="pr-primary">Find a public match →</Link><Link href="/profile/collection?section=mastery" className="pr-back">Scripture Hero Achievements →</Link></section>
 <section className="pr-panel"><h2>How rewards work</h2><div className="pr-award"><b>+20 XP</b><b>+5 coins</b><span>per eligible completed match</span></div><ul><li>Sign in and finish a public match with at least two qualifying signed-in players.</li><li>At least 5 graded rounds; answer 75% or more and get 3 or more correct.</li><li>Up to 5 rewarded completions per creator quiz, at least 7 rolling days apart even when updated or republished. Replay anytime for game points. Keep at least 5 minutes between rewarded matches, up to 6 rewarded matches per day (Manila time).</li><li>Guests still earn match points, but no persistent XP or coins.</li></ul></section>
 {wallet&&<section className="pr-panel"><div className="pr-row"><div><h2>Public Hero Collection</h2><small>{CHARACTERS.filter(c=>owns(c.id)).length} / {CHARACTERS.length} owned</small></div><b className="gold">● {wallet.coins} coins</b></div><p>40 free heroes · 12 collectible heroes at 30 public coins each. Equip your public hero for Find Match.</p>
 <HeroCategoryTabs category={category} onChange={c=>{if(!busy){setCategory(c);select(undefined);warn("");}}}/>
 {hero&&<section className="pr-confirm" role="region" aria-label={locked?"Confirm public hero unlock":"Confirm public hero equip"}><div className="pr-row"><CharacterAvatar characterId={hero.id} color={characterDefaultColor(hero.id)} item="none" size={108}/><div><h3>{hero.name}</h3><small>{locked?"Locked public hero":"Owned public hero"}</small></div></div>
 {locked?<><strong className="gold">{wallet.coins} → {Math.max(wallet.coins-heroCost,0)} public coins</strong><p>{wallet.coins>=heroCost?"Unlock and equip this account-owned public hero.":"You need "+(heroCost-wallet.coins)+" more public coins."}</p></>:<p>{active?"Already equipped.":"Equip this public hero for free."}</p>}
 {error&&<p role="alert">{error}</p>}<div className="pr-row"><button disabled={busy} onClick={()=>{select(undefined);warn("");}}>Cancel</button><button className="pr-primary" disabled={busy||active||(locked&&wallet.coins<heroCost)} onClick={()=>void apply()}>{busy?"Saving…":active?"Equipped":locked?"Confirm public unlock":"Confirm equip"}</button></div><small>No real money. This does not change your class rewards.</small></section>}
 {message&&<p className="pr-success" role="status">{message}</p>}
 <div className="pr-grid">{heroesForCategory(category).map(c=><button key={c.id} type="button" data-owned={owns(c.id)} aria-pressed={c.id===selected} disabled={busy} onClick={()=>{select(c.id);warn("");tell("");}}><CharacterPicture characterId={c.id}/><strong>{c.name}</strong><small>{wallet.equipped===c.id?"✓ Equipped":owns(c.id)?"Owned · Equip":"Locked · "+heroCost+" coins"}</small></button>)}</div></section>}
 <Link className="pr-back" href="/my-classes">Class rewards are separate → My Classes</Link>
 </main>
}
