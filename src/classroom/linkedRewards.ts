"use client";
import { db } from "./model";
import type { RecordCard } from "./Student";
export type LinkedRewardsIdentity = { linkId:string; studentName:string };
export type LegacyRewardsIdentity = { code:string; student:string };
export type RewardsIdentity = LinkedRewardsIdentity | LegacyRewardsIdentity;
export const linkedRewardsIdentity=(identity?:RewardsIdentity):identity is LinkedRewardsIdentity=>!!identity&&"linkId" in identity;
export const linkedRewardsDenied=(message:string)=>/Linked class rewards unavailable/.test(message);
export async function linkedRewardsRpc(op:string,args:object):Promise<RecordCard>{
 const {data,error}=await db().rpc("quest_linked_rewards",{op,args});
 if(error){if(["42501","PGRST301","PGRST302"].includes(error.code))throw Error("Linked class rewards unavailable. Reconnect your class or use Student ID and PIN.");throw Error("Class rewards connection interrupted. Try again.");}
 if(data?.error)throw Error(String(data.error)); return data as RecordCard;
}
