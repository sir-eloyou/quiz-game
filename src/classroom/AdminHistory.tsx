"use client";
import {useEffect,useRef,useState} from "react";
import {db} from "./model";
import {ReportStatements} from "./ReportStatements";
import {masterReportRequest,type MasterReportInbox} from "./MasterAdminReports";
type History={revision:string;title:string;time:string;decision:string;reason:string};
type RoleEvent={id:string;target:string;action:"grant"|"revoke";reason:string;time:string};
export function AdminHistory(){
 const [pub,setPub]=useState<History[]>([]),[reports,setReports]=useState<MasterReportInbox>(),[roles,setRoles]=useState<RoleEvent[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState("");const generation=useRef(0);
 async function load(){const g=++generation.current;setBusy(true);setError("");try{
 const [a,b,c]=await Promise.all([db().rpc("quest_owner_review",{op:"mine",args:{}}),masterReportRequest<MasterReportInbox>("inbox"),db().rpc("quest_manage_reviewers",{op:"history",args:{}})]);
 if(a.error||c.error)throw Error("Audit unavailable.");if(g===generation.current){setPub(a.data?.history??[]);setReports(b);setRoles(c.data??[]);}
 }catch{if(g===generation.current){setPub([]);setReports(undefined);setRoles([]);setError("Cannot load audit history. Refresh to retry.");}}finally{if(g===generation.current)setBusy(false);}}
 useEffect(()=>{void load();return()=>{generation.current++;};},[]);
 return <section className="stack review-history" aria-label="Master Admin audit history"><div className="line"><h2>Audit history</h2><button disabled={busy} onClick={()=>void load()}>Refresh</button></div><p>Owner approvals, report resolutions and reviewer role changes. Original reports remain retained.</p>{busy&&<p role="status">Loading history…</p>}{error&&<p role="alert">{error}</p>}{!busy&&!error&&<>
 <details open><summary>Owner approval history ({pub.length})</summary>{pub.map(h=><article key={h.revision}><strong>{h.title}</strong><p>{new Date(h.time).toLocaleString()} · Approved</p><p>{h.reason}</p></article>)}{!pub.length&&<p>No owner approvals yet.</p>}</details>
 <details open><summary>Report resolution history ({reports?.history.length??0})</summary>{reports?.history.map(h=><article key={h.id}><strong>{h.title}</strong><p>{h.mine?"Own quiz":"Other creator"} · {h.decision.replaceAll("-"," ")} · {h.reportCount} reports</p><small>{new Date(h.time).toLocaleString()}</small>{h.response&&<p className="master-response">{h.response}</p>}<ReportStatements code={h.code} resolutionId={h.id}/></article>)}{!reports?.history.length&&<p>No report resolutions yet.</p>}</details>
 <details open><summary>Role change history ({roles.length})</summary>{roles.map(h=><article key={h.id}><strong>{h.target}</strong><p>{h.action==="grant"?"Reviewer assigned":"Reviewer revoked"} · Master Admin · {new Date(h.time).toLocaleString()}</p><p>{h.reason}</p></article>)}{!roles.length&&<p>No role changes yet.</p>}</details></>}</section>;
}
