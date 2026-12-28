"use client";
import {useState} from "react";
import styles from "./preview.module.css";
import VerseMastery from "./VerseMastery";
import { ScriptureQuests } from "./ScriptureQuests";

type Track = "quests" | "verse" | "ponder";
type Study = {title:string; reference:string; url:string; prompt:string; options:string[]; correct:number; explain:string; reflect:string};
const books = ["Old Testament","New Testament","Book of Mormon"] as const;
const studies: Record<typeof books[number], Study[]> = {
  "Old Testament":[
    {title:"Courage to lead",reference:"Joshua 1:7–9",url:"https://www.churchofjesuschrist.org/study/scriptures/ot/josh/1?lang=eng",prompt:"What was Joshua encouraged to do as he prepared to lead?",options:["Be courageous and follow the law","Seek his own glory","Avoid every difficult task"],correct:0,explain:"Joshua was encouraged to act courageously and faithfully follow God's instructions.",reflect:"Where could you act with more courage this week?"},
    {title:"Faith under pressure",reference:"Daniel 6:10–23",url:"https://www.churchofjesuschrist.org/study/scriptures/ot/dan/6?lang=eng",prompt:"What did Daniel continue doing even after a decree forbade it?",options:["Training for battle","Praying to God","Building a palace"],correct:1,explain:"Daniel continued his practice of prayer despite the danger.",reflect:"What helps you stay consistent with a good habit?"},
  ],
  "New Testament":[
    {title:"A neighbor in need",reference:"Luke 10:30–37",url:"https://www.churchofjesuschrist.org/study/scriptures/nt/luke/10?lang=eng",prompt:"What made the Samaritan a neighbor in the parable?",options:["His wealth","His journey","His compassionate help"],correct:2,explain:"The Samaritan acted with mercy toward a wounded traveler.",reflect:"Who could you help in a practical way today?"},
    {title:"Every gift matters",reference:"Mark 12:41–44",url:"https://www.churchofjesuschrist.org/study/scriptures/nt/mark/12?lang=eng",prompt:"Why did Jesus notice the widow's offering?",options:["She gave out of her need","She chose a costly gift","She asked for attention"],correct:0,explain:"Her small offering represented a much greater sacrifice than gifts made from abundance.",reflect:"How can you give sincerely, even when you have little?"},
  ],
  "Book of Mormon":[
    {title:"A challenging task",reference:"1 Nephi 17:7–17",url:"https://www.churchofjesuschrist.org/study/scriptures/bofm/1-ne/17?lang=eng",prompt:"How did Nephi respond when instructed to build a ship?",options:["He abandoned the task","He asked where to obtain materials for tools","He waited for his brothers to build it"],correct:1,explain:"Nephi asked where to find ore for making tools and began preparing.",reflect:"What is one useful first step toward a difficult goal?"},
    {title:"Serve one another",reference:"Mosiah 2:17",url:"https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/2?lang=eng",prompt:"What principle did King Benjamin teach about serving others?",options:["Service is only for leaders","Service earns public praise","Serving others is a way to serve God"],correct:2,explain:"King Benjamin connected serving fellow people with serving God.",reflect:"Choose a small act of service you can do this week."},
  ],
};
const titles={quests:"Scripture Quests",verse:"Verse Mastery",ponder:"Ponder & Apply"};
export function StudyTrial(props:{track:Track;onBack:()=>void}) {
  if(props.track==="quests")return <ScriptureQuests onBack={props.onBack}/>;
  if(props.track==="verse")return <VerseMastery onBack={props.onBack}/>; return <LegacyStudyTrial {...props}/>;
}
function LegacyStudyTrial({track,onBack}: {track:Track;onBack:()=>void}) {
  const [book,setBook]=useState<typeof books[number]>("Old Testament");
  const [stage,setStage]=useState(0);
  const [unlocked,setUnlocked]=useState(0);
  const [answer,setAnswer]=useState<number|null>(null);
  const [reflection,setReflection]=useState("");
  const [saved,setSaved]=useState(false);
  const [finished,setFinished]=useState(false);
  const [review,setReview]=useState(false);
  const items=studies[book];
  const item=items[stage];
  function reset(b:typeof books[number]) {setBook(b);setStage(0);setUnlocked(0);setAnswer(null);setReflection("");setSaved(false);setFinished(false);setReview(false)}
  function advance() {if(stage===items.length-1)setFinished(true);else {setStage(n=>n+1);setAnswer(null);setSaved(false);setReflection("");setReview(false)}}
  const quiz=track!=="ponder";
  return <section className={styles.quiz}>
    <div className={styles.heading}><div><p className={styles.eyebrow}>Study tools · Trial</p><h1 className={styles.pageTitle}>{titles[track]}</h1><p className={styles.muted}>{track==="quests"?"Complete each story question to unlock the next stage.":track==="verse"?"Match scripture references to their meaning, then check your understanding.":"Read a short explanation and reflect on a practical application."}</p></div><button className={styles.secondary} onClick={onBack}>Back to arena</button></div>
    <div className={styles.tabs} aria-label="Scripture collections">{books.map(b=><button key={b} aria-pressed={book===b} onClick={()=>reset(b)}>{b}</button>)}</div>
    <div className={styles.progressRow}><span>{track==="quests"?"Quest stage":"Study card"} {stage+1} of {items.length}</span><strong>{finished?"Complete":track==="quests"?`${unlocked+1} of ${items.length} unlocked`:"Practice only"}</strong></div>
    {track==="quests"&&<div className={styles.tabs}>{items.map((d,i)=><button key={d.title} disabled={i>unlocked} aria-pressed={stage===i} onClick={()=>{setStage(i);setAnswer(null);setFinished(false)}}>{i+1}. {d.title}{i>unlocked?" · Locked":""}</button>)}</div>}
    {finished?<div className={styles.question}><h2>{track==="quests"?"Quest complete!":"Study complete!"}</h2><p>No scores or reflections were sent to the classroom.</p><button className={styles.primary} onClick={()=>reset(book)}>Review again</button></div>:<>
      <article className={styles.question}><p className={styles.eyebrow}>{item.title}</p><h2>{track==="verse"?`What is the meaning of ${item.reference}?`:track==="ponder"?item.reference:item.prompt}</h2><a className={styles.back} href={item.url} target="_blank" rel="noreferrer">Read source · {item.reference}</a>{track==="ponder"&&<p>{item.explain}</p>}{track==="verse"&&<p className={styles.muted}>Choose the statement that best summarizes the passage.</p>}</article>
      {quiz&&<div className={styles.answers}>{(track==="verse"?item.options.map((option,i)=>i===item.correct?item.explain:option):item.options).map((option,i)=><button key={option} disabled={answer!==null} data-state={answer===null?"":i===item.correct?"correct":answer===i?"incorrect":"other"} onClick={()=>{setAnswer(i);if(i===item.correct)setUnlocked(n=>Math.max(n,Math.min(stage+1,items.length-1)))}}><span>{String.fromCharCode(65+i)}</span>{option}</button>)}</div>}
      {quiz&&answer!==null&&<div className={styles.feedback} role="status"><div><strong>{answer===item.correct?"Correct!":"Not quite yet."}</strong><p>{item.explain}</p>{track==="verse"&&review&&<p>Recall the reference again before your next review: {item.reference}.</p>}</div>{answer!==item.correct?<button className={styles.primary} onClick={()=>setAnswer(null)}>Try again</button>:track==="verse"&&!review?<button className={styles.primary} onClick={()=>setReview(true)}>Review meaning</button>:<button className={styles.primary} onClick={advance}>{stage===items.length-1?"Finish":"Next stage"}</button>}</div>}
      {track==="ponder"&&<div className={styles.footerCard}><div style={{width:"100%"}}><label htmlFor="trial-reflection"><strong>{item.reflect}</strong></label><p>Private temporary reflection. Not submitted or stored.</p><textarea id="trial-reflection" value={reflection} onChange={e=>{setReflection(e.target.value);setSaved(false)}} maxLength={500} rows={4} style={{display:"block",width:"100%",border:"1px solid #7583a3",borderRadius:12,padding:12,marginTop:12,background:"#11182b",color:"#fff"}} placeholder="Write a thought if you wish…"/><button className={styles.secondary} onClick={()=>setSaved(true)} disabled={!reflection.trim()}>Mark reflected</button>{saved&&<p role="status">Reflection marked in this temporary trial.</p>}</div><button className={styles.primary} onClick={advance}>{stage===items.length-1?"Finish reflection":"Next reflection"}</button></div>}
    </>}
    <div className={styles.footerCard}><strong>Private practice only</strong><p>Original study prompts based on the linked scripture passages. No verse excerpts, accounts, or real scores.</p></div>
  </section>
}
