"use client";
import {useEffect,useState} from "react";
import {COURSE_NAMES,CORE_SOURCE,TRAINING_SOURCE,PASSAGES,mastered,reviewNeeded,optionsFor,updateProgress,sanitizeProgress,STORAGE_KEY,type Course,type Direction,type Progress} from "./doctrinalMastery";
import styles from "./mastery.module.css";
type Mode="learn"|Direction|"review";
const modes: {id:Mode;label:string;detail:string}[]=[
 {id:"learn",label:"Learn",detail:"Read the reference and its meaning."},
 {id:"meaning",label:"Recall meaning",detail:"Choose the meaning of a reference."},
 {id:"reference",label:"Recall reference",detail:"Choose the reference for a meaning."},
 {id:"review",label:"Review missed",detail:"Try previously missed recall cards again."}
];
export default function VerseMastery({onBack}:{onBack:()=>void}){
 const [course,setCourse]=useState<Course>("Old Testament");
 const [mode,setMode]=useState<Mode>("learn");
 const [index,setIndex]=useState(0);
 const [choice,setChoice]=useState<string|null>(null);
 const [progress,setProgress]=useState<Progress>({});
 const [ready,setReady]=useState(false);
 const [storageOK,setStorageOK]=useState(true);
 const [search,setSearch]=useState("");
 const [confirmReset,setConfirmReset]=useState(false);
 const [reviewIds,setReviewIds]=useState<string[]>([]);
 const [reviewDirections,setReviewDirections]=useState<Record<string,Direction>>({});
 useEffect(()=>{try {setProgress(sanitizeProgress(JSON.parse(localStorage.getItem(STORAGE_KEY)??"{}")))}catch{setStorageOK(false)}finally{setReady(true)}},[]);
 useEffect(()=>{if(!ready)return;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(progress))}catch{setStorageOK(false)}},[progress,ready]);
 const all=PASSAGES[course];
 const visible=mode==="review"?all.filter(p=>reviewIds.includes(p.id)):all;
 const item=visible[index];
 const direction:Direction=mode==="reference"?"reference":mode==="review"&&item?reviewDirections[item.id]??"meaning":"meaning";
 const courseMastered=all.filter(p=>mastered(progress[p.id])).length;
 const courseLearned=all.filter(p=>progress[p.id]?.learned).length;
 const totalMastered=Object.values(PASSAGES).flat().filter(p=>mastered(progress[p.id])).length;
 function snapshotReview(next:Course){const cards=PASSAGES[next].filter(p=>reviewNeeded(progress[p.id]));setReviewIds(cards.map(p=>p.id));setReviewDirections(Object.fromEntries(cards.map(p=>[p.id,(progress[p.id]?.referenceReview?"reference":"meaning") as Direction])))}
 function goCourse(next:Course){setCourse(next);setIndex(0);setChoice(null);setSearch("");setConfirmReset(false);if(mode==="review")snapshotReview(next)}
 function goMode(next:Mode){setMode(next);setIndex(0);setChoice(null);setSearch("");setConfirmReset(false);if(next==="review")snapshotReview(course)}
 function selectCard(id:string){const at=visible.findIndex(p=>p.id===id);if(at>=0){setIndex(at);setChoice(null)}}
 function move(delta:number){setIndex(n=>Math.max(0,Math.min(visible.length-1,n+delta)));setChoice(null)}
 function choose(id:string){if(!item||choice!==null)return;setChoice(id);setProgress(p=>updateProgress(p,item.id,direction,id===item.id))}
 const correct=choice!==null&&choice===item?.id;
 return <section className={styles.mastery} aria-label="Doctrinal Mastery practice">
   <header className={styles.head}><div><p className={styles.eyebrow}>Seminary study · Private practice</p><h1>Verse Mastery</h1><p>Doctrinal Mastery · 96 assigned passages across four Seminary courses.</p></div><button className={styles.secondary} type="button" onClick={onBack}>Back to arena</button></header>
   <div className={styles.studyIntro}><strong>How to study</strong><p>Read each passage using its official source, then recall its meaning and reference. Correct answers in both directions count toward mastery on this device. Missed cards remain available for review.</p><p className={styles.small}><a href={CORE_SOURCE} target="_blank" rel="noreferrer">Official Seminary reference list</a> · <a href={TRAINING_SOURCE} target="_blank" rel="noreferrer">2026 curriculum guidance</a>. 24 passages per course; the meanings here are study paraphrases, not official key phrases or quotations.</p></div>
   <div className={styles.total} aria-live="polite"><div><strong>{totalMastered} / 96</strong> <span>passages mastered</span></div><progress max={96} value={totalMastered} aria-label="Overall mastery progress"/></div>
   <div className={styles.courses} role="group" aria-label="Seminary courses">{COURSE_NAMES.map(c=><button key={c} type="button" aria-pressed={course===c} onClick={()=>goCourse(c)}><span>{c}</span><small>{PASSAGES[c].filter(p=>mastered(progress[p.id])).length} / 24 mastered</small></button>)}</div>
   <div className={styles.summary} aria-live="polite"><strong>{course}</strong><span>{courseLearned}/24 studied · {courseMastered}/24 mastered</span><progress max={24} value={courseMastered} aria-label="Course mastery progress"/></div>
   <div className={styles.modes} role="group" aria-label="Study modes">{modes.map(m=><button type="button" aria-pressed={mode===m.id} onClick={()=>goMode(m.id)} key={m.id}><b>{m.label}</b><small>{m.detail}</small></button>)}</div>
   <div className={styles.grid}>

    <article className={styles.card}>{!item?<><h2>No missed cards to review</h2><p>Try recall meaning or recall reference first.</p><button className={styles.primary} onClick={()=>goMode("meaning")}>Practice recall</button></>:<>
      <p className={styles.eyebrow}>Card {index+1} of {visible.length} · {mode==="learn"?"Familiarize":mode==="review"?"Retry":direction==="meaning"?"Recall meaning":"Recall reference"}</p>
      <h2>{mode==="learn"?item.reference:direction==="meaning"?item.reference:"Which scripture teaches this?"}</h2>
      {mode==="learn"?<><p className={styles.meaning}>{item.meaning}</p><a className={styles.source} href={item.url} target="_blank" rel="noreferrer">Read passage in Gospel Library ↗</a><p className={styles.small}>Read the scripture itself to memorize its wording, then explain its message in your own words.</p><button type="button" className={styles.primary} onClick={()=>setProgress(p=>updateProgress(p,item.id,"learn"))}>{progress[item.id]?.learned?"Studied ✓":"Mark studied"}</button></>:<>
       <p className={styles.meaning}>{direction==="reference"?item.meaning:"Choose the study meaning that best matches this passage."}</p>
       <div className={styles.answers} role="group" aria-label="Recall options">{optionsFor(course,item,direction).map((o,i)=><button type="button" key={o.id} disabled={choice!==null} data-result={choice===null?"":o.id===item.id?"correct":choice===o.id?"wrong":""} onClick={()=>choose(o.id)}><b>{String.fromCharCode(65+i)}</b><span>{o.label}</span>{choice!==null&&(o.id===item.id||choice===o.id)&&<small>{o.id===item.id?"Correct":"Try again"}</small>}</button>)}</div>
       {choice!==null&&<div className={styles.feedback} role="status"><h3>{correct?"Correct!":"Keep practicing."}</h3><strong>{item.reference}</strong><p>{item.meaning}</p><a className={styles.source} href={item.url} target="_blank" rel="noreferrer">Read official passage ↗</a>{!correct?<button className={styles.primary} onClick={()=>setChoice(null)}>Try again</button>:<p>Recall progress saved on this device.</p>}</div>}
      </>}
      <nav className={styles.navigation} aria-label="Card navigation"><button className={styles.secondary} type="button" disabled={index===0} onClick={()=>move(-1)}>Previous</button><button className={styles.primary} type="button" disabled={index===visible.length-1} onClick={()=>move(1)}>Next passage</button></nav>
     </>}</article>
    <aside className={styles.roster}><h2>Passage list <small>{visible.length}</small></h2><label className={styles.search}>Find a reference<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="e.g. Moses 1" /></label><div className={styles.list} role="group" aria-label="Doctrinal mastery passages">{visible.filter(p=>p.reference.toLowerCase().includes(search.toLowerCase().trim())).map(p=><button type="button" key={p.id} aria-pressed={item?.id===p.id} onClick={()=>selectCard(p.id)}><span>{p.reference}</span><small>{mastered(progress[p.id])?"Mastered":reviewNeeded(progress[p.id])?"Review":progress[p.id]?.learned?"Studied":"New"}</small></button>)}</div>{visible.length>0&&!visible.some(p=>p.reference.toLowerCase().includes(search.toLowerCase().trim()))&&<p>No matching reference.</p>}</aside>
   </div>
   <footer className={styles.privacy}><div><strong>Private progress on this device</strong><p>{storageOK?"No grades, names, reflections or classroom records are submitted.":"Browser storage is unavailable. Progress stays in this open tab."}</p><p>Independent study aid, not an official Seminary application. Read the original scripture and Church materials using the links provided.</p></div><div className={styles.resetControls}><button type="button" className={styles.secondary} aria-expanded={confirmReset} disabled={confirmReset} onClick={()=>setConfirmReset(true)}>Reset mastery progress</button>{confirmReset&&<div className={styles.resetConfirm} role="group" aria-label="Confirm mastery reset"><p>Clear only your Verse Mastery progress on this device?</p><button type="button" className={styles.secondary} onClick={()=>{setProgress({});setReviewIds([]);setIndex(0);setChoice(null);setConfirmReset(false)}}>Confirm reset</button><button type="button" className={styles.secondary} onClick={()=>setConfirmReset(false)}>Keep progress</button></div>}</div></footer>
 </section>
}
