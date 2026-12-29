"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { db } from "./model";

type LinkedClass={id:string;className:string;studentName:string;verifiedAt:string};
type OwnedClass={id:string;name:string;studentCount:number;codeExpiresAt?:string};
type RosterRow={id:string;name:string;status:"verified"|"reset_required"|"not_linked";verifiedAt?:string;hasPIN:boolean};
type History={date:string;title:string;subject:string;score:number;rank:number;total:number;correct:number};
type Progress={className:string;studentName:string;history:History[]};
type ClassCode={code:string;expiresAt:string};
async function identity<T>(op:string,args:object={}):Promise<T> {
  const {data,error}=await db().rpc("quest_student_identity",{op,args});
  if(error)throw Error("Student linking is currently unavailable. Please try again.");
  if(data?.error)throw Error(String(data.error));
  return data as T;
}
const humanDate=(value:string)=>new Date(value).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
export default function StudentIdentity({initialTab="joined"}:{initialTab?:"joined"|"teacher"}){
  const [tab,setTab]=useState<"joined"|"teacher">(initialTab);
  const [classes,setClasses]=useState<LinkedClass[]>([]);
  const [owned,setOwned]=useState<OwnedClass[]>([]);
  const [selected,setSelected]=useState("");
  const [roster,setRoster]=useState<RosterRow[]>([]);
  const [code,setCode]=useState<ClassCode>();
  const [progress,setProgress]=useState<Progress>();
  const [confirm,setConfirm]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [formOpen,setFormOpen]=useState(false);
  const active=useRef(false);
  const sequence=useRef(0);
  const pinRef=useRef<HTMLInputElement>(null);
  const sessionOwner=useRef<string|null>(null);
  const [showPin,setShowPin]=useState(false);
  async function fetchClasses(){const a=await identity<{classes:LinkedClass[]}>("mine");setClasses(a.classes);}
  async function fetchOwned(){const a=await identity<{classes:OwnedClass[]}>("teacher_classes");setOwned(a.classes);}
  async function fetchRoster(id:string){const seq=++sequence.current;const a=await identity<{students:RosterRow[]}>("teacher_roster",{classId:id});if(seq===sequence.current)setRoster(a.students);}
  async function run(task:()=>Promise<void>){
    if(active.current)return;
    active.current=true;setBusy(true);setError("");setMessage("");
    try{await task()}catch(e){setError(e instanceof Error?e.message:"Please try again.")}
    finally{active.current=false;setBusy(false)}
  }
  useEffect(()=>{let alive=true;Promise.all([identity<{classes:LinkedClass[]}>("mine"),identity<{classes:OwnedClass[]}>("teacher_classes")])
    .then(([a,b])=>{if(alive){setClasses(a.classes);setOwned(b.classes)}})
    .catch(e=>{if(alive)setError(e instanceof Error?e.message:"Student linking is unavailable.");})
    .finally(()=>{if(alive)setLoading(false)});
    return()=>{alive=false;sequence.current++;};
  },[]);
  useEffect(()=>{const {data:{subscription}}=db().auth.onAuthStateChange((event,session)=>{const uid=session?.user?.id??null;if(event==="SIGNED_OUT"||(sessionOwner.current&&uid!==sessionOwner.current)){sequence.current++;setClasses([]);setOwned([]);setRoster([]);setCode(undefined);setProgress(undefined);setFormOpen(false);if(pinRef.current)pinRef.current.value="";window.location.assign(uid?"/my-classes":"/login?next=/my-classes");return;}if(uid)sessionOwner.current=uid;});return()=>subscription.unsubscribe()},[]);
  useEffect(()=>{if(!code)return;const id=setTimeout(()=>setCode(undefined),60000);return()=>clearTimeout(id)},[code]);
  async function link(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,data=new FormData(form);
    const args={code:String(data.get("code")||"").trim(),student:String(data.get("student")||"").trim(),pin:String(data.get("pin")||"")};
    form.reset();setShowPin(false);
    await run(async()=>{await identity<{ok:true}>("link",args);await fetchClasses();setFormOpen(false);setMessage("Class connected. You can open your progress without entering your PIN again.")});
  }
  const current=owned.find(c=>c.id===selected);
  const switchTab=(value:"joined"|"teacher")=>{if(busy)return;sequence.current++;setTab(value);setCode(undefined);setProgress(undefined);setConfirm(undefined);setError("");setMessage("");setRoster([]);setSelected("");setFormOpen(false);};
  return <main className="cq-identity">
    <section className="ci-heading">
      <div><span className="ci-eyebrow">STUDENT IDENTITY</span><h1>My classes</h1><p>Connect your existing class record to your account. Your grades stay with your class.</p></div>
      {tab==="joined"&&<button type="button" className="ci-primary" onClick={()=>setFormOpen(!formOpen)} disabled={busy||loading}>＋ Link a class</button>}
    </section>
    <nav className="ci-tabs" aria-label="My classes sections">
      <button aria-pressed={tab==="joined"} onClick={()=>switchTab("joined")}>Joined classes</button>
      <button aria-pressed={tab==="teacher"} onClick={()=>switchTab("teacher")}>Manage student links</button>
    </nav>
    {error&&<p role="alert" className="ci-alert">{error}</p>}
    {message&&<p role="status" className="ci-success">{message}</p>}
    {loading?<p role="status">Loading your classes…</p>:tab==="joined"?<>
      {formOpen&&<form onSubmit={link} className="ci-card ci-link-form">
        <div className="ci-line"><h2>Link your class</h2><button type="button" className="ci-small" disabled={busy} onClick={()=>{setFormOpen(false);setShowPin(false)}}>Close</button></div>
        <p>Ask your teacher for a student-link code, then verify your existing Student ID and private PIN.</p>
        <label>Class link code<input name="code" required autoComplete="off" spellCheck={false} placeholder="Paste the teacher’s link code" maxLength={36} pattern="[0-9a-fA-F-]{36}"/></label>
        <label>Student ID<input name="student" required autoComplete="off" maxLength={80} placeholder="Your existing roster ID"/></label>
        <label>Private PIN<span className="ci-password"><input ref={pinRef} name="pin" required type={showPin?"text":"password"} autoComplete="off" inputMode="numeric" pattern="[0-9]{6,12}" maxLength={12} placeholder="6–12 digits"/><button type="button" onClick={()=>setShowPin(!showPin)} aria-label={showPin?"Hide PIN":"Show PIN"}>{showPin?"Hide":"Show"}</button></span></label>
        <p className="ci-note">Your PIN is checked securely and never saved in this browser. Only one account can connect to each roster record.</p>
        <button className="ci-primary" disabled={busy} type="submit">{busy?"Checking…":"Verify & link class"}</button>
      </form>}
      <section className="ci-list"><h2>Linked classes <small>{classes.length}</small></h2>
        {classes.length===0?<div className="ci-card ci-empty"><span className="ci-symbol" aria-hidden>◎</span><h3>No linked classes yet</h3><p>Connect to an existing student record to view your class results without repeating your PIN.</p><button className="ci-primary" onClick={()=>setFormOpen(true)} disabled={busy}>Link your first class</button></div>:
          <div className="ci-grid">{classes.map(c=><article className="ci-card" key={c.id}><span className="ci-verified">✓ Verified student</span><h3>{c.className}</h3><p>{c.studentName}</p><small>Linked {humanDate(c.verifiedAt)}</small><button className="ci-primary" disabled={busy} onClick={()=>run(async()=>setProgress(await identity<Progress>("progress",{id:c.id})))}>View class progress</button><Link className="ci-join-game" href={"/join?link="+encodeURIComponent(c.id)}>Join class game →</Link></article>)}</div>}
      </section>
      {progress&&<section className="ci-card ci-history"><div className="ci-line"><div><span className="ci-eyebrow">CLASS PROGRESS</span><h2>{progress.className}</h2><p>{progress.studentName}</p></div><button className="ci-small" onClick={()=>setProgress(undefined)}>Close</button></div>
        <h3>Recent completed quizzes</h3>{progress.history.length===0?<p>No completed classroom games yet.</p>:<div className="ci-results">{progress.history.map((row,i)=><article key={i}><div><strong>{row.title}</strong><small>{humanDate(row.date)} {row.subject?" · "+row.subject:""}</small></div><div className="ci-stat"><strong>{row.score} pts</strong><small>{row.correct}/{row.total} correct · Rank {row.rank}</small></div></article>)}</div>}
        <p className="ci-note">These are your existing class grades. Class games can recognize this linked record. Rewards purchases remain on their current verified path.</p>
      </section>}
      <section className="ci-card ci-legacy"><div><h3>No email account?</h3><p>Students can still use a room code, Student ID and PIN.</p></div><Link href="/student">Use Student ID & PIN</Link></section>
    </>:<>
      <section className="ci-card ci-teacher"><h2>Teacher · Student links</h2><p>Only you can manage records in classes you own. Issue a class-link code, inspect verification status, or revoke an incorrect link. Grades remain untouched.</p>
      {owned.length===0?<p>No owned classes. <Link href="/classroom?tab=classes">Create or manage a classroom</Link></p>:<label>Select your class<select value={selected} disabled={busy} onChange={e=>{const id=e.target.value;setSelected(id);setCode(undefined);setConfirm(undefined);setRoster([]);setMessage("");if(id)void run(()=>fetchRoster(id))}}><option value="">Choose a class</option>{owned.map(c=><option value={c.id} key={c.id}>{c.name} · {c.studentCount} students</option>)}</select></label>}
      {current&&<><div className="ci-line ci-code-line"><div><h3>Student-link code</h3><small>{current.codeExpiresAt?"Current code expires "+humanDate(current.codeExpiresAt):"No code issued yet"} · expires after 7 days</small></div><button disabled={busy} className="ci-primary" onClick={()=>run(async()=>{if(current.codeExpiresAt&&!window.confirm("Create a new code? The old code will stop working."))return;const c=await identity<ClassCode>("teacher_code",{classId:selected});setCode(c);await fetchOwned();setMessage("New class link code created. Share it only with your students.")})}>Generate new code</button></div>
      {code&&<div className="ci-issued"><label>New code (shown for 60 seconds)<output>{code.code}</output></label><button type="button" onClick={()=>run(async()=>{await navigator.clipboard.writeText(code.code);setMessage("Class link code copied.")})}>Copy code</button></div>}
      <div className="ci-line"><h3>Roster verification</h3><Link href="/classroom?tab=classes">Open roster / reset PIN</Link></div>
      {roster.length===0?<p>No students in this class.</p>:<div className="ci-results">{roster.map(row=><article key={row.id}><div><strong>{row.name}</strong><small>ID {row.id}</small></div><div className="ci-roster-actions"><span className={row.status==="verified"?"ci-verified":"ci-pending"}>{row.status==="verified"?"Verified":row.status==="reset_required"?"PIN reset required":row.hasPIN?"Not linked":"No PIN"}</span>{row.status==="verified"&&(confirm===row.id?<><button className="ci-danger" disabled={busy} onClick={()=>run(async()=>{await identity("teacher_unlink",{classId:selected,student:row.id});setConfirm(undefined);await fetchRoster(selected);setMessage("Link revoked. Reset the student's PIN in the roster before they can link again.")})}>Confirm unlink</button><button className="ci-small" onClick={()=>setConfirm(undefined)}>Cancel</button></>:<button className="ci-small" disabled={busy} onClick={()=>setConfirm(row.id)}>Unlink</button>)}</div></article>)}</div>}
      <p className="ci-note">Resetting a student’s PIN also revokes any existing account link. A teacher can issue a new PIN to recover a student’s account safely.</p></>}
      </section>
    </>}
  </main>
}
