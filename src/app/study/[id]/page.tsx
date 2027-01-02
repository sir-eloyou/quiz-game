import Link from "next/link";
import {notFound} from "next/navigation";
import {Header} from "@/components/Header";
import {createClient} from "@/lib/supabase/server";
import {safeEditionStudyGuide} from "@/lib/studyGuide";
import {guideForEdition,guideId,officialSchedule} from "@/lib/comeFollowMeStudy";
import "@/classroom/style.css";
import "./study.css";
export default async function StudyPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))notFound();
 let edition:{code:string;title:string;access:string}|undefined;
 let authored:ReturnType<typeof safeEditionStudyGuide>;
 try{const db=await createClient(),{data,error}=await db.rpc("quest_public_study_guide",{p_edition:id});if(!error)authored=safeEditionStudyGuide(data);
 if(!authored){const {data,error}=await db.rpc("quest_access",{op:"library",args:{}});if(!error&&Array.isArray(data))edition=data.find(v=>v.code===id&&v.access==="public");}}catch{}
 const curated=edition&&guideForEdition(edition.code,edition.title,edition.access);
 const guide=authored?{...authored,theme:authored.title,week:""}:curated;
 if(!guide&&edition)return <><Header/><main className="desk stack cfm-study">
  <Link href="/#home-public-title" className="cfm-back">← Public quizzes</Link>
  <section className="sheet cfm-hero stack"><span className="cfm-eyebrow">GENERAL STUDY GUIDE</span>
   <h1>{edition.title}</h1><p>A simple study plan for this public quiz. No answers or private questions are shown.</p>
  </section>
  <section className="sheet stack"><h2>Study checklist</h2><ol className="cfm-prompts">
   <li>Review the lesson or notes for this topic.</li>
   <li>Explain the main ideas in your own words.</li>
   <li>Practice with the quiz and revisit anything you found difficult.</li>
  </ol></section>
  <section className="sheet stack"><h2>Ready to play?</h2><Link className="cfm-match" href={"/?hub=hero&mode=classic&quiz="+edition.code+"#game-hub"}>Try quiz →</Link></section>
 </main></>;
 if(!guide)return <><Header/><main className="desk stack"><section className="sheet stack"><h1>Study guide unavailable</h1><p>This guide is available only for a matching current public edition.</p><Link href="/library">Back to quiz library →</Link></section></main></>;
 return <><Header/><main className="desk stack cfm-study">
 <Link href="/library" className="cfm-back">← Quiz library</Link>
 <section className="sheet cfm-hero stack"><span className="cfm-eyebrow">{curated?"COME, FOLLOW ME · NEW TESTAMENT 2027":"QUIZ STUDY GUIDE"}</span>{guide.week&&<small>{guide.week}</small>}<h1>{guide.theme}</h1><p>{guide.overview}</p><span className="cfm-badge">Reading & reflection · No quiz questions or rewards</span></section>
 <section className="sheet stack"><h2>{curated?"Read the scriptures":"Reading links"}</h2><p>{curated?"Open each chapter in the official Church Gospel Library website.":"Open the reviewed source links for this lesson."}</p><div className="cfm-readings">{guide.readings.map(r=><a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5h6a2 2 0 0 1 2 2v13a3 3 0 0 0-3-2H4zM20 5h-6a2 2 0 0 0-2 2v13a3 3 0 0 1 3-2h5z"/></svg><strong>{r.label}</strong><svg className="cfm-external" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></a>)}</div>{curated&&<a className="cfm-source" href={officialSchedule} target="_blank" rel="noopener noreferrer">Official Come, Follow Me schedule <svg className="cfm-external" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></a>}</section>
 <section className="sheet stack"><h2>Reflect & apply</h2><p>These original open-ended ideas are for personal study, not quiz answers.</p><ol className="cfm-prompts">{guide.reflection.map(p=><li key={p}>{p}</li>)}</ol></section>
 <section className="sheet stack"><h2>Ready to play?</h2><p>Find a live opponent or group. Your study time does not earn game scores.</p><Link className="cfm-match" href={"/?hub=hero&mode=classic&quiz="+guide.id+"#game-hub"}>Try quiz →</Link></section>
 </main></>;
}
