"use client";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
import {isCharacterId,characterDefaultColor,DEFAULT_LOOK,type CharacterId,type CharacterLook} from "@/lib/characters";
import {SHOP_ITEMS} from "@/lib/shopCatalog";
export type PersonalOutfit={hero:CharacterId;gear:Record<string,string>};
export type JourneySource={linkId:string;label:string;xp:number;coins:number;recentCompleted:number;graded:number;correct:number};
export type Journey={account:string;default:PersonalOutfit|null;classes:JourneySource[];public:{xp:number;coins:number;rewardedMatches:number};journey:{xp:number;level:number;nextXp:number;recentClassCompleted:number;recentClassGraded:number;recentClassCorrect:number;verifiedQuests:number;achievements:string[]}};
const num=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
export function cleanGear(value:unknown):Record<string,string>{
 if(!value||typeof value!=="object"||Array.isArray(value))return {};
 return Object.fromEntries(Object.entries(value).filter(([slot,sku])=>typeof sku==="string"&&SHOP_ITEMS.some(i=>i.id===sku&&i.slot===slot)));
}
export function outfitLook(o:PersonalOutfit|null):CharacterLook{
 if(!o)return DEFAULT_LOOK;
 return {characterId:o.hero,color:characterDefaultColor(o.hero),item:"none",rewards:Object.values(o.gear).join(",")};
}
async function verifiedClient(account:string){
 const client=createBrowserSupabaseClient();
 const {data:{user}}=await client.auth.getUser();
 if(!user||user.id!==account||user.is_anonymous)throw Error("Sign in again to see your hero.");
 return client;
}
export async function heroJourney(account:string):Promise<Journey>{
 const client=await verifiedClient(account);const {data,error}=await client.rpc("quest_hero_journey");
 if(error||data?.error||data?.account!==account||!Array.isArray(data?.classes)||!data.public||!data.journey)throw Error("Journey progress unavailable. Please try again.");
 const j=data.journey,p=data.public;if(![j.xp,j.level,j.nextXp,j.recentClassCompleted,j.recentClassGraded,j.recentClassCorrect,j.verifiedQuests,p.xp,p.coins,p.rewardedMatches].every(num)||!Array.isArray(j.achievements))throw Error("Journey progress unavailable.");
 const classes:JourneySource[]=data.classes.filter((c:JourneySource)=>c&&typeof c.linkId==="string"&&typeof c.label==="string"&&[c.xp,c.coins,c.recentCompleted,c.graded,c.correct].every(num));
 return {account,default:isCharacterId(data.default?.hero)?{hero:data.default.hero,gear:cleanGear(data.default.gear)}:null,classes,public:p,journey:{...j,achievements:j.achievements.filter((x:unknown)=>typeof x==="string").slice(0,12)}};
}
export type HeroPlayOptions={eligible:CharacterId[];selected:CharacterId;mainHero:CharacterId|null;classHero?:CharacterId|null;mainEligible?:boolean;gear?:Record<string,string>};
export async function heroPlay(account:string,op:"read"|"set_main"|"set_class"|"clear_class",args:Record<string,unknown>):Promise<HeroPlayOptions>{
 return playWithClient(await verifiedClient(account),account,op,args);
}

// One class preview only. Never reuse verification across code or account changes.
export function prepareClassHeroRead(account:string){
 const checked=verifiedClient(account).catch(()=>null);
 return async (code:string,linkId:string)=>{
  const client=await checked;
  if(!client)throw Error("Sign in again to see your hero.");
  return playWithClient(client,account,"read",{context:"class",code,linkId});
 };
}
async function playWithClient(client:Awaited<ReturnType<typeof verifiedClient>>,account:string,op:"read"|"set_main"|"set_class"|"clear_class",args:Record<string,unknown>):Promise<HeroPlayOptions>{
 const {data,error}=await client.rpc("quest_hero_play",{op,args:op==="read"?args:{...args,expectedAccount:account}});
 if(error||data?.error||!Array.isArray(data?.eligible)||!isCharacterId(data?.selected))throw Error(typeof data?.error==="string"?data.error:"Hero selection unavailable. Try again.");
 const eligible:CharacterId[]=data.eligible.filter(isCharacterId);
 if(!eligible.includes(data.selected))throw Error("Hero selection unavailable.");
 return {eligible,selected:data.selected,mainHero:isCharacterId(data.mainHero)?data.mainHero:null,classHero:isCharacterId(data.classHero)?data.classHero:null,mainEligible:typeof data.mainEligible==="boolean"?data.mainEligible:undefined,...((args.context==="class"||args.context==="solo")?{gear:cleanGear(data.gear)}:{})};
}
