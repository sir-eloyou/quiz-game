"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {db} from "@/classroom/model";
import {studentSections,type StudentSection} from "@/classroom/studentSections";
const destinations:[StudentSection,string,string][]=[
 ["progress","Results, missions and rankings","M4 20v-6m7 6V9m7 11V4"],
 ["collection","Owned and locked heroes","M3 5h13v16H3zM7 2h13v15M9.5 9l1.3 2.6 2.7.4-2 2 .5 3-2.5-1.4L7 17l.5-3-2-2 2.7-.4z"],
 ["shop","Spend earned coins on gear and pets","M3 10l3-6h12l3 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v7h14v-7M10 20v-5h4v5"]
];
type ClassCard={id:string;className:string;studentName:string};
export function LinkedClassRewards(){
 const [classes,setClasses]=useState<ClassCard[]>([]),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
 useEffect(()=>{let active=true;db().rpc("quest_student_identity",{op:"mine",args:{}}).then(({data,error})=>{if(!active)return;if(error||data?.error){setFailed(true);return;}setClasses(data?.classes||[]);}).then(()=>{if(active)setLoading(false)});return()=>{active=false};},[]);
 return <section className="pf-rewards"><span className="pf-tag">For students</span><h2>Class rewards</h2>
 {loading?<p role="status">Checking linked classes…</p>:failed?<p role="alert">Linked classes unavailable. Try My Classes or use Student ID &amp; PIN.</p>:classes.length===1?<p className="pf-class-chip">✓ {classes[0].className} · Verified class</p>:classes.length>1?<p className="pf-class-chip">✓ {classes.length} linked classes · Choose your class</p>:<p>No linked classes yet. Connect your existing student record to open class rewards.</p>}
 <div className="pf-reward-links">{destinations.map(([key,detail,path])=><Link key={key} href={classes.length===1?"/student?link="+encodeURIComponent(classes[0].id)+"&section="+key:"/my-classes?section="+key}>
 <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={path}/></svg><span>{studentSections[key]}<small>{detail}</small></span><span aria-hidden>→</span></Link>)}</div>
 <Link href="/my-classes" className="pf-action">My Classes · Manage linked accounts →</Link>
 <details className="pf-legacy"><summary>Use Student ID &amp; PIN instead</summary><p>Students without an email account can use a current or past classroom room code, Student ID and PIN.</p><Link href="/student">Open legacy class rewards →</Link></details>
 </section>
}
