"use client";
import {db} from "./model";
import type {CharacterId} from "@/lib/characters";
export type PublicWallet={xp:number;coins:number;unlocked:CharacterId[];equipped:CharacterId|null;dailyEarned:number;dailyCap:number;lastAward:string|null;day:string};
export type PublicRewardOutcome={status:"earned"|"not_eligible"|"need_signed_players"|"daily_cap"|"edition_cap"|"cooldown"|"guest"|"sign_in";xp:number;coins:number};
export async function publicRewards(op:"read"|"unlock"|"equip",args:object={}):Promise<PublicWallet>{
 const {data,error}=await db().rpc("quest_public_rewards",{op,args});
 if(error)throw Error("Public rewards unavailable. Please sign in or try again.");
 if(data?.error)throw Error(String(data.error));return data as PublicWallet;
}
export const publicRewardExplanation:Record<PublicRewardOutcome["status"],string>={
 earned:"You earned public account rewards!",not_eligible:"This match didn't meet the public reward participation requirements.",
 need_signed_players:"At least two qualifying signed-in players are needed for public rewards.",
 daily_cap:"You reached today's public reward limit.",edition_cap:"You've already earned today's reward for this quiz.",
 cooldown:"Wait five minutes between rewarded matches.",guest:"Guests earn game points only. Sign in to earn public rewards.",sign_in:"Sign in again to open your public account rewards."
};
