"use client";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
import "./public-quiz-reward-card.css";

export type QuizRewardEligibility={earned:number;remaining:number;nextRewardAt:string|null;status:"available"|"quiz_cooldown"|"complete"|"daily_cap"|"match_cooldown"};
type EligibilityState={key:string;data:Record<string,QuizRewardEligibility>;status:"loading"|"ready"|"unavailable"|"guest"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function valid(v:unknown):v is QuizRewardEligibility{if(!v||typeof v!=="object")return false;const a=v as QuizRewardEligibility;return Number.isInteger(a.earned)&&a.earned>=0&&a.earned<=5&&a.remaining===5-a.earned&&(a.nextRewardAt===null||(typeof a.nextRewardAt==="string"&&Number.isFinite(Date.parse(a.nextRewardAt))))&&["available","quiz_cooldown","complete","daily_cap","match_cooldown"].includes(a.status);}
export function usePublicRewardEligibility(codes:string[],signedIn:boolean,account?:string):EligibilityState{
 const keys=[...new Set(codes.filter(c=>uuid.test(c)))].sort().slice(0,50).join(",");
 const key=(account||"")+"/"+keys;
 const [state,setState]=useState<EligibilityState>({key:"",data:{},status:"loading"});
 useEffect(()=>{
  let active=true,serial=0;
  const client=db(),controller=new AbortController();
  if(!signedIn||!account||!keys){setState({key,data:{},status:!signedIn||!account?"guest":"ready"});return()=>controller.abort();}
  function clear(status:EligibilityState["status"]){if(active)setState({key,data:{},status});}
  async function load(){
   const request=++serial;
   clear("loading");
   try{
    const {data,error}=await client.rpc("quest_public_reward_eligibility",{codes:keys.split(",")}).abortSignal(controller.signal);
    if(!active||request!==serial)return;
    if(error||!data||typeof data!=="object"||Array.isArray(data)||"error" in data){clear("unavailable");return;}
    const visible:Record<string,QuizRewardEligibility>={};
    for(const c of keys.split(",")){const v=data[c];if(valid(v))visible[c]=v;}
    setState({key,data:visible,status:"ready"});
   }catch{if(active&&request===serial)clear("unavailable");}
  }
  void load();
  const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||(session?.user&&session.user.id!==account)){active=false;serial++;controller.abort();setState({key,data:{},status:"guest"});}
  });
  function refresh(){if(active&&document.visibilityState==="visible")void load();}
  document.addEventListener("visibilitychange",refresh);
  return()=>{active=false;serial++;controller.abort();subscription.unsubscribe();document.removeEventListener("visibilitychange",refresh);};
 },[key,keys,signedIn,account]);
 return state.key===key?state:{key,data:{},status:!signedIn||!account?"guest":"loading"};
}
function dateLabel(when:string){return new Intl.DateTimeFormat("en-PH",{timeZone:"Asia/Manila",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(when))+" PHT";}
function waitLabel(when:string){const ms=Date.parse(when)-Date.now();if(ms<=0)return "Check again for your next reward";const days=Math.ceil(ms/86400000);if(days>1)return "Next reward in "+days+" days";const hours=Math.ceil(ms/3600000);const minutes=Math.max(1,Math.ceil(ms/60000));return "Next reward in "+(hours>1?hours+" hours":minutes+" min");}
export function PublicQuizRewardCard({value,status,loginNext="/library"}:{value?:QuizRewardEligibility;status:EligibilityState["status"];loginNext?:string}){
 if(status==="guest")return <section className="pq-reward-card guest" aria-label="Public reward eligibility"><strong>✦ Earn public rewards</strong><p>Sign in to see your personal reward eligibility.</p><a className="pq-signin" href={"/login?next="+encodeURIComponent(loginNext)}>Sign in →</a></section>;
 if(!value)return <section className="pq-reward-card neutral" aria-label="Public reward eligibility"><strong>{status==="loading"?"Checking rewards…":"Reward eligibility unavailable"}</strong><p>{status==="loading"?"Checking your saved reward progress.":"You can still play. Your server-confirmed rewards will be checked after the match."}</p></section>;
 const quiet=value.status==="complete",ready=value.status==="available";
 let title="",description;
 switch(value.status){
 case "available":title="✦ Reward available";description=<><b className="pq-award">+5 coins · +20 XP</b> for an eligible match.</>;break;
 case "complete":title="✓ All rewards claimed";description=<>All 5 rewards earned for this quiz. Keep playing for game points.</>;break;
 case "quiz_cooldown":title="◷ Reward cooldown";description=<>{value.nextRewardAt?<><b>{waitLabel(value.nextRewardAt)}</b> · {dateLabel(value.nextRewardAt)}.</>:"Wait 7 days after the last reward."} Replay anytime.</>;break;
 case "daily_cap":title="◷ Daily reward limit";description=<>You reached today’s 6-reward limit (Manila time). Replay anytime.</>;break;
 case "match_cooldown":title="◷ Recent reward";description=<>Wait 5 minutes between rewarded matches. Replay anytime.</>;break;
 }
 return <section className={"pq-reward-card "+(quiet?"finished":ready?"available":"cooling")} aria-label="Public reward eligibility">
  <div className="pq-reward-row"><strong>{title}</strong><span>{value.earned}/5 earned</span></div>
  <div className="pq-steps" role="progressbar" aria-label="Lifetime quiz rewards" aria-valuemin={0} aria-valuemax={5} aria-valuenow={value.earned}>{Array.from({length:5},(_,i)=><i key={i} className={i<value.earned?"done":""}/>)}</div>
  <p>{description}</p>
 </section>;
}
