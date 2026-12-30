"use client";
import {useEffect,useRef,useState} from "react";
import type {ModerationRole} from "@/lib/supabase/moderation";
import {db,type Question} from "./model";
import {StudyGuideReview} from "./StudyGuideReview";
import {ReviewPreview} from "./ReviewPreview";
import {AdminReview} from "./AdminReview";
import {ReportStatements} from "./ReportStatements";
type Entry={code:string;title:string;access:"pending"|"public";questions:Question[]};
async function request<T>(op:string,args:object={}):Promise<T>{const {data,error}=await db().rpc("quest_access",{op,args});if(error)throw Error(error.message);return data;}
export function ReviewWorkspace({role,account}:{role:ModerationRole;account:string}){
 const [entries,setEntries]=useState<Entry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [studyReviewed,setStudyReviewed]=useState<Set<string>>(new Set());
 const [busy,setBusy]=useState(false),[allowed,setAllowed]=useState(false);const epoch=useRef(0),flight=useRef(false),alive=useRef(true);
 async function refresh(){
  const g=++epoch.current;setLoading(true);setError("");
  try{const {data:r,error:e}=await db().rpc("quest_moderation_role");if(e||r!==role)throw Error("Your review access is no longer available.");
   const items=await request<Entry[]>("queue");if(alive.current&&g===epoch.current){setAllowed(true);setEntries(items);}
  }catch(e){if(alive.current&&g===epoch.current){setEntries([]);setAllowed(false);setError((e as Error).message);}}
  finally{if(alive.current&&g===epoch.current)setLoading(false);}
 }
 useEffect(()=>{alive.current=true;void refresh();const {data:{subscription}}=db().auth.onAuthStateChange((event,session)=>{
  if(event==="SIGNED_OUT"||(session?.user?.id&&session.user.id!==account)){epoch.current++;setEntries([]);setAllowed(false);location.assign("/library");}
 });return()=>{alive.current=false;epoch.current++;subscription.unsubscribe();};},[account,role]);
 async function decide(v:Entry,op:"approve"|"reject"){
  if(flight.current||!allowed||op==="approve"&&v.access==="pending"&&!studyReviewed.has(v.code))return;
  if(!window.confirm(v.access==="public"?(op==="approve"?"Dismiss current reports on this edition?":"Unpublish this public edition?"):(op==="approve"?"Approve this submitted edition?":"Reject this submission?")))return;
  flight.current=true;setBusy(true);setNotice("");setError("");
  try{await request(op,{code:v.code});if(alive.current){setNotice("Review decision saved.");await refresh();}}
  catch(e){if(alive.current){const message=(e as Error).message;await refresh();setError(message);}}
  finally{flight.current=false;if(alive.current)setBusy(false);}
 }
 const queue=<div className="stack" aria-label="Independent review queue"><div className="line"><h2>Review queue</h2><button disabled={loading||busy} onClick={()=>void refresh()}>Refresh</button></div><p>Review other creators’ submitted editions and reported public quizzes only.</p>
 {loading&&<p role="status">Loading review queue…</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{!loading&&!entries.length&&!error&&<p>No submissions or reports waiting.</p>}
 {entries.map(v=><details id={"review-"+v.code} key={v.code} className="review-card"><summary>{v.access==="pending"?"Pending submission":"Reported quiz"} · {v.title}</summary>{v.access==="public"&&<ReportStatements code={v.code} refreshKey={epoch.current}/>}<ReviewPreview questions={v.questions}/><StudyGuideReview code={v.code} onReviewed={v.access==="pending"?()=>setStudyReviewed(prev=>new Set(prev).add(v.code)):undefined}/>{v.access==="pending"&&!studyReviewed.has(v.code)&&<small>Check the submitted Study Guide (or confirm no guide) before approving.</small>}<div className="line">{(["approve","reject"] as const).map(op=><button key={op} disabled={busy||loading||op==="approve"&&v.access==="pending"&&!studyReviewed.has(v.code)} onClick={()=>void decide(v,op)}>{v.access==="pending"?(op==="approve"?"Approve":"Reject"):(op==="approve"?"Dismiss report":"Unpublish")}</button>)}</div></details>)}</div>;
 return <main className="desk stack moderation-workspace"><section className="sheet stack moderation-heading"><div className="line"><div className="grow"><h1>{role==="master"?"Admin":"Review"}</h1><p>{role==="master"?"One place for moderation, reports, roles and audit history.":"Independent moderation only. Review other creators’ submissions and reports."}</p></div><small>{role==="master"?"Master Admin":"Assigned reviewer"}</small></div></section>
 {!allowed?(loading?<p role="status">Checking moderation access…</p>:<section className="sheet"><p role="alert">{error||"Review access is unavailable."}</p><a href="/library">Back to library →</a></section>):role==="master"?<AdminReview count={entries.length} refresh={refresh}>{queue}</AdminReview>:<section className="sheet stack admin-review">{queue}</section>}</main>;
}
