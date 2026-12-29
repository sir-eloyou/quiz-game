"use client";
import {useState} from "react";
import {CharacterPicture} from "@/components/CharacterPicture";
import {CharacterAvatar} from "@/components/CharacterAvatar";
import {HeroCategoryTabs} from "@/components/HeroCategoryTabs";
import {type HeroCategory} from "@/lib/scriptureHeroes";
import {CHARACTERS,characterCategory,heroesForCategory,freeHeroes,heroCost,characterDefaultColor,DEFAULT_LOOK,type CharacterId,type CharacterLook} from "@/lib/characters";
import {linkedRewardsRpc,linkedRewardsDenied,type LinkedRewardsIdentity} from "./linkedRewards";
import type {RecordCard} from "./Student";
import {styleFor} from "./Rewards";

export function ClassHeroCollection({card,identity,busy,setBusy,update,onAccessLost}:{card:RecordCard;identity:LinkedRewardsIdentity;busy:boolean;setBusy:(v:boolean)=>void;update:(r:RecordCard)=>void;onAccessLost?:(m:string)=>void}){
 const [category,chooseCategory]=useState<HeroCategory>(()=>card.look?characterCategory(card.look.characterId):"Classic");
 const [selected,select]=useState<CharacterId>(),[error,warn]=useState(""),[message,tell]=useState("");
 const owns=(id:CharacterId)=>freeHeroes.some(x=>x.id===id)||card.unlocked.includes(id);
 const hero=CHARACTERS.find(x=>x.id===selected);
 const chosenLook:CharacterLook=hero?(card.look?.characterId===hero.id?card.look:{characterId:hero.id,color:characterDefaultColor(hero.id),item:"none"}):(card.look??DEFAULT_LOOK);
 const locked=hero?!owns(hero.id):false;
 const active=hero?.id===card.look?.characterId;
 function pick(id:CharacterId){if(busy)return;warn("");tell("");select(id);}
 async function confirm(){if(!hero||busy||active)return;setBusy(true);warn("");
  try{const result=await linkedRewardsRpc(locked?"unlock_hero":"equip_hero",{linkId:identity.linkId,look:chosenLook});update(result);tell(hero.name+(locked?" unlocked and equipped.":" equipped.")+" Your next classroom game will use this hero.");select(undefined);}
  catch(e){const msg=(e as Error).message;if(linkedRewardsDenied(msg)){onAccessLost?.(msg);return;}warn(msg);}
  finally{setBusy(false);}
 }
 return <section className="sheet stack linked-hero-collection" aria-label="Class hero collection">
  <div className="line"><div><h2>My Collection</h2><small>{CHARACTERS.filter(c=>owns(c.id)).length} / {CHARACTERS.length} heroes owned</small></div><strong className="gold class-hero-wallet">● {card.coins} coins</strong></div>
  <p>Unlock and equip heroes using coins earned in {card.className}. Your gear and pets stay with this class.</p>
  <div className="line"><button type="button" disabled={busy} aria-pressed={category==="Classic"} onClick={()=>{chooseCategory("Classic");select(undefined);warn("");}}>Unlockable heroes · {heroCost} coins</button></div>
  <HeroCategoryTabs category={category} onChange={value=>{if(!busy){chooseCategory(value);select(undefined);warn("");}}}/>
  {hero&&<div className="hero-unlock-confirm reward-tile stack" role="region" aria-label={locked?"Confirm hero unlock":"Confirm hero equip"}>
   <div className="hero-unlock-preview"><CharacterAvatar {...chosenLook} rewards={styleFor(card)} size={118}/><div><small>{locked?"Locked hero":"Owned hero"}</small><h3>{hero.name}</h3><p>{card.className} · {identity.studentName}</p></div></div>
   {locked?<><strong className="gold">{card.coins} coins → {card.coins>=heroCost?card.coins-heroCost:card.coins} coins after unlock</strong><p>{card.coins>=heroCost?"Unlock permanently in this class and equip for the next classroom game.":"You need "+(heroCost-card.coins)+" more class coins."}</p></>:<p>{active?"Already equipped for this class.":"Equip for your next classroom game at no cost."}</p>}
   <small>✓ Verified class account · No PIN or real money</small>
   {error&&<p role="alert">{error}</p>}
   <div className="line"><button type="button" disabled={busy} onClick={()=>{select(undefined);warn("");}}>Cancel</button><button type="button" className="primary" disabled={busy||active||(locked&&card.coins<heroCost)} onClick={()=>void confirm()}>{busy?"Saving…":active?"Equipped":locked?"Confirm unlock & equip":"Confirm equip"}</button></div>
  </div>}
  {message&&<strong className="gold" role="status">{message}</strong>}
  <div className="collection linked-hero-grid">
   {heroesForCategory(category).map(c=>{const owned=owns(c.id),equipped=card.look?.characterId===c.id;return <button type="button" key={c.id} data-owned={owned} aria-pressed={selected===c.id} disabled={busy} onClick={()=>pick(c.id)}>
    <CharacterPicture characterId={c.id} className="size-12 mx-auto"/><b>{c.name}</b><small>{equipped?"✓ Equipped":owned?(freeHeroes.some(x=>x.id===c.id)?"Free · Equip":"Owned · Equip"):"Locked · "+heroCost+" coins"}</small>
   </button>})}
  </div>
  <small>Class heroes and coins are separate from your public/guest games. Changing your equipped hero does not interrupt a game already underway.</small>
 </section>
}
