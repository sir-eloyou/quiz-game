"use client";
import { db } from "./model";
export type LinkedRoomPreview={eligible:true;linkId:string;className:string;studentName:string;roomCode:string};
export type LinkedRoomJoin={ok:true;linkId:string;seatId:string};
export async function linkedRoomRpc<T>(op:string,args:object,signal?:AbortSignal):Promise<T>{
 const request=db().rpc("quest_linked_room",{op,args});
 const {data,error}=await (signal?request.abortSignal(signal):request);
 if(error){if(["42501","PGRST301","PGRST302"].includes(error.code))throw Error("Linked classroom access unavailable. Check the room code or use Student ID and PIN.");throw Error("Linked classroom connection interrupted. Try again.");}
 if(data?.error)throw Error(String(data.error));
 return data as T;
}
