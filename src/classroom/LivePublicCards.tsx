"use client";
import {PublicQuizRewardCard,usePublicRewardEligibility} from "@/components/PublicQuizRewardCard";
import { useMemo, useState } from "react";
import Link from "next/link";
import {useStudyGuideAvailability} from "@/lib/useStudyGuideAvailability";
import { useLiveCounts, useOwnWaiting } from "./liveActivity";
import { QuizReportDialog } from "./QuizReportDialog";
import "./live-activity.css";

type PublicQuiz={code:string;title:string;count:number};
export function LivePublicCards({items,signedIn=false,account}:{items:PublicQuiz[];signedIn?:boolean;account?:string}) {
  const [query,search]=useState(""), [liveOnly,setLiveOnly]=useState(false);
  const matches=useMemo(()=>items.filter(v=>v.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),[items,query]);
  const {counts,status}=useLiveCounts(matches.map(v=>v.code));
  const studyGuides=useStudyGuideAvailability(items);
  const own=useOwnWaiting(items.map(v=>v.code));
  const shown=liveOnly?matches.filter(v=>counts[v.code]?.online>0):matches;
  const reward=usePublicRewardEligibility(shown.map(v=>v.code),signedIn,account);
  const activeTitle=items.find(v=>v.code===own?.code)?.title;
  const ready=own&&(own.phase==="ready"&&own.players>=2 || ["countdown","open","reveal"].includes(own.phase));
  return <section className="cq-live-section stack" aria-label="Public quiz live activity">
    <div className="cq-live-controls"><label className="cq-live-search"><span className="sr-only">Search public quizzes</span><input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search quizzes…" aria-label="Search public quizzes"/></label><div className="cq-live-filter" role="group" aria-label="Filter by live activity">
      <button type="button" aria-pressed={liveOnly} onClick={()=>setLiveOnly(true)}><i className="cq-live-dot online"/>Live activity</button><button type="button" aria-pressed={!liveOnly} onClick={()=>setLiveOnly(false)}>All quizzes</button>
    </div></div>
    <p className="cq-live-note">Recently active public quiz sessions only. Refreshes every few seconds while this page is open. No names or classroom activity.</p>
    {status==="unavailable"&&<p className="cq-live-unavailable" role="status">Live activity unavailable. You can still find a match.</p>}
    <div className="cq-live-grid">
      {shown.map(v=>{const c=counts[v.code];const waiting=c?.waiting??0;const url="/match?quiz="+encodeURIComponent(v.code)+(c?.joinMode?"&mode="+c.joinMode:"")+(c?.joinGroup!==null&&c?.joinGroup!==undefined?"&group="+(c.joinGroup?"1":"0"):"");return <article key={v.code} className="sheet cq-live-card">
        <div><h2><a className="cq-live-title-link" href={"/library#quiz="+encodeURIComponent(v.code)} onClick={e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();location.hash="quiz="+encodeURIComponent(v.code);location.reload();}}>{v.title}</a></h2><small>{v.count} {v.count===1?"question":"questions"}</small></div>
        <div className="cq-live-counts" aria-label="Recent activity">
          {c? <><span className={c.online?"cq-online":"cq-muted"}><i className={"cq-live-dot "+(c.online?"online":"off")}/>{c.online?c.online+" online":"Offline"}</span><span className={waiting?"cq-waiting":"cq-muted"}><i className={"cq-live-dot "+(waiting?"waiting":"off")}/>{waiting?waiting+" waiting":"No one waiting"}</span></>:<span className="cq-muted"><i className="cq-live-dot off"/>{status==="loading"?"Checking activity…":"Activity unavailable"}</span>}
        </div>
        <PublicQuizRewardCard value={reward.data[v.code]} status={reward.status}/>
        <div className="cq-live-actions">{studyGuides.has(v.code)&&<Link href={"/study/"+v.code}>Study guide</Link>}<QuizReportDialog code={v.code} title={v.title} account={signedIn?account:undefined} /><Link className={waiting?"cq-live-primary":""} href={url}>{waiting?"Join match":c?"Start waiting":"Find match"}</Link></div>
      </article>})}
      {!shown.length&&<div className="sheet cq-live-card"><h2>{!matches.length?"No matching quizzes":liveOnly?(status==="loading"?"Checking live activity…":status==="unavailable"?"Live activity unavailable":"No active quizzes found"):"No matching quizzes"}</h2><p>{!matches.length?"Try a different search.":liveOnly?(status==="loading"?"Checking recent activity.":"Browse all quizzes or start waiting for players."):"Try a different search."}</p>{liveOnly&&<button type="button" onClick={()=>setLiveOnly(false)}>All quizzes</button>}</div>}
      <aside className="sheet cq-live-help"><h2>How matching works</h2><p>Choose a public quiz, nickname, hero and mode, then join its real match queue. You can return to the library while waiting. Once a match is ready, reopen it here.</p><small>Only active public sessions are counted. Guests and accounts may participate.</small></aside>
    </div>
    {own&&activeTitle&&<div className="cq-live-toast" role="status"><div><strong>{ready?"Match ready!":"You're waiting"}</strong><p>{activeTitle}{ready?" · "+own.players+" joined":""}{own.otherReady>0?" · "+own.otherReady+" ready":""}</p></div><Link href={"/match?quiz="+encodeURIComponent(own.code)}>{ready?"Join now":"Resume match"}</Link></div>}
  </section>;
}
