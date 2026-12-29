"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {publicRewards,type PublicWallet} from "@/classroom/publicRewards";
import {db} from "@/classroom/model";
import "./public-rewards-link.css";
export function PublicRewardsLink({signedIn=false,compact=false}:{signedIn?:boolean;compact?:boolean}){
 const [wallet,setWallet]=useState<PublicWallet>();useEffect(()=>{if(!signedIn){setWallet(undefined);return;}let active=true;publicRewards("read").then(w=>{if(active)setWallet(w)}).catch(()=>{});const {data:{subscription}}=db().auth.onAuthStateChange(e=>{if(e==="SIGNED_OUT"){active=false;setWallet(undefined)}});return()=>{active=false;subscription.unsubscribe()}},[signedIn]);
 return <Link href={signedIn?"/public-rewards":"/login?next=/public-rewards"} className={compact?"public-rewards-link public-rewards-compact":"public-rewards-link"}><span aria-hidden>✦</span><span>Public Rewards{compact&&signedIn&&wallet?" · "+wallet.coins+" coins":null}{!compact&&<small>{signedIn&&wallet?wallet.xp+" Public XP · "+wallet.coins+" Public Coins · Separate from class rewards":"Earn public XP and coins · separate from your classes"}</small>}</span><span aria-hidden>→</span></Link>
}
