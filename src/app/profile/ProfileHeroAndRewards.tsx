"use client";
import {useLinkedClassHero} from "@/classroom/useLinkedClassHero";
import {MyHero} from "./MyHero";
import {LinkedClassRewards} from "./LinkedClassRewards";
export function ProfileHeroAndRewards({account}:{account:string}){const linked=useLinkedClassHero(account);return <div className="pf-grid"><MyHero linked={linked}/><LinkedClassRewards linked={linked}/></div>;}
