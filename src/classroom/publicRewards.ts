"use client";
import {db} from "./model";
import type {CharacterId} from "@/lib/characters";
export type PublicWallet={xp:number;coins:number;unlocked:CharacterId[];equipped:CharacterId|null;dailyEarned:number;dailyCap:number;lastAward:string|null;day:string};
export type PublicRewardOutcome={status:"earned"|"not_eligible"|"need_signed_players"|"daily_cap"|"edition_cap"|"cooldown"|"guest"|"sign_in";xp:number;coins:number;quizRewardsEarned?:number;quizRewardsRemaining?:number;quizNextRewardAt?:string|null};
export async function publicRewards(op:"read"|"unlock"|"equip",args:object={}):Promise<PublicWallet>{
 const {data,error}=await db().rpc("quest_public_rewards",{op,args});
 if(error)throw Error("Public rewards unavailable. Please sign in or try again.");
 if(data?.error)throw Error(String(data.error));return data as PublicWallet;
}
export const publicRewardExplanation:Record<PublicRewardOutcome["status"],string>={
 earned:"You earned public account rewards!",not_eligible:"This match didn't meet the public reward participation requirements.",
 need_signed_players:"At least two qualifying signed-in players are needed for public rewards.",
 daily_cap:"You reached today's public reward limit.",edition_cap:"This quiz’s next public reward is not available yet. Replays still count for game points, but award no extra XP or coins.",
 cooldown:"Wait five minutes between rewarded matches.",guest:"Guests earn game points only. Sign in to earn public rewards.",sign_in:"Sign in again to open your public account rewards."
};

export function publicRewardProgress(outcome:PublicRewardOutcome):string|undefined{
 const count=outcome.quizRewardsEarned,remaining=outcome.quizRewardsRemaining;
 if(!Number.isInteger(count)||!Number.isInteger(remaining)||count===undefined||remaining===undefined||count<0||count>5||remaining!==5-count)return;
 if(remaining===0)return "5/5 rewards earned for this quiz. Replay anytime; no further public XP or coins.";
 const date=outcome.quizNextRewardAt&&Number.isFinite(Date.parse(outcome.quizNextRewardAt))?new Intl.DateTimeFormat("en-PH",{timeZone:"Asia/Manila",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(outcome.quizNextRewardAt))+" PHT":null;
 return count+"/5 rewards earned · "+remaining+" remaining"+(date?". Next quiz reward available from "+date+".":".");
}
