"use client";
import Link from "next/link";
import {HeroModel} from "@/components/CharacterPicker";
import {HeroVoiceCaption} from "@/components/HeroVoiceCaption";
import {useHeroVoice} from "@/components/useHeroVoice";
import {characterName,characterCategory,type CharacterLook} from "@/lib/characters";
import {equippedRewardNames} from "@/classroom/Rewards";
import type {LinkedClassHeroState} from "@/classroom/useLinkedClassHero";
import "./linked-class-hero.css";
function EquippedModel({look}:{look:CharacterLook}){
 const name=characterName(look.characterId);
 const voice=useHeroVoice(look.characterId);
 const speaking=voice.status==="speaking";
 return <div className="class-hero-model" data-equipped-hero={look.characterId} data-equipment={look.rewards??""}>
  <HeroModel value={look} voice={voice.mouth} onTap={speaking?voice.stop:voice.play} tapLabel={speaking?"Stop hero voice":"Hear "+name+" and see a move"}/>
  <div className="sr-only"><HeroVoiceCaption voice={voice} controls={false}/></div>
 </div>
}
export function LinkedClassHero({state,profile=false}:{state:LinkedClassHeroState;profile?:boolean}){
 const {classes,selected,status,look,card}=state;
 const rewardNames=card?equippedRewardNames(card):[];
 const collection=selected?"/student?link="+encodeURIComponent(selected.id)+"&section=collection":"/my-classes";
 return <div className={"class-hero-panel"+(profile?" class-hero-profile":"")} aria-label="My equipped class hero">
  <div className="class-hero-kicker"><span aria-hidden="true">✦</span> My class hero</div>
  {classes.length>1?<label className="class-hero-select">Class<select value={selected?.id??""} onChange={e=>state.choose(e.target.value)} aria-label="Choose class for displayed hero">
   <option value="">Choose your class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.className}</option>)}
  </select></label>:selected?<div className="class-hero-class" title={selected.className}>✓ {selected.className}</div>:null}
  {status==="ready"&&look?<><div className="class-hero-stage"><EquippedModel key={look.characterId} look={look}/></div><div className="class-hero-meta"><strong>{characterName(look.characterId)}</strong><span>{characterCategory(look.characterId)} · Equipped</span>
   {rewardNames.length>0?<ul aria-label="Equipped class gear and pets">{rewardNames.map(n=><li key={n}>{n}</li>)}</ul>:<small>No gear or pet equipped</small>}
  </div><Link className="class-hero-link" href={collection}>My collection →</Link></>
  :status==="ready"?<div className="class-hero-empty"><span aria-hidden="true">◇</span><strong>No hero equipped yet</strong><small>Choose an unlocked hero in your classroom. Your class items stay separate.</small><Link className="class-hero-link" href={collection}>My collection →</Link></div>
  :status==="choose"?<div className="class-hero-empty"><span aria-hidden="true">✦</span><strong>Choose your class</strong><small>Your heroes and equipment stay with each class.</small></div>
  :status==="error"?<div className="class-hero-empty" role="alert"><strong>Class hero unavailable</strong><small>Refresh or check your linked class. No previous class equipment is shown.</small><button type="button" onClick={()=>void state.refresh()}>Try again</button><Link className="class-hero-link" href="/my-classes">My Classes →</Link></div>
  :<div className="class-hero-empty" role="status"><span aria-hidden="true">✦</span><strong>Checking class hero…</strong></div>}
 </div>
}
