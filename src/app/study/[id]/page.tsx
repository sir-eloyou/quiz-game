import Link from "next/link";
import {notFound} from "next/navigation";
import {Header} from "@/components/Header";
import {createClient} from "@/lib/supabase/server";
import {guideForEdition,guideId,officialSchedule} from "@/lib/comeFollowMeStudy";
import "@/classroom/style.css";
import "./study.css";
export default async function StudyPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!guideId(id))notFound();
 let edition:{code:string;title:string;access:string}|undefined;
 try{const db=await createClient(),{data,error}=await db.rpc("quest_access",{op:"library",args:{}});if(!error&&Array.isArray(data))edition=data.find(v=>v.code===id&&v.access==="public");}catch{}
 const guide=edition&&guideForEdition(edition.code,edition.title,edition.access);
 if(!guide)return <><Header/><main className="desk stack"><section className="sheet stack"><h1>Study guide unavailable</h1><p>This guide is available only for a matching current public edition.</p><Link href="/library">Back to quiz library →</Link></section></main></>;
 return <><Header/><main className="desk stack cfm-study">
 <Link href="/library" className="cfm-back">← Quiz library</Link>
 <section className="sheet cfm-hero stack"><span className="cfm-eyebrow">COME, FOLLOW ME · NEW TESTAMENT 2027</span><small>{guide.week}</small><h1>{guide.theme}</h1><p>{guide.overview}</p><span className="cfm-badge">Scripture reading · No quiz questions or rewards</span></section>
 <section className="sheet stack"><h2>Read the scriptures</h2><p>Open each chapter in the official Church Gospel Library website.</p><div className="cfm-readings">{guide.readings.map(r=><a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5h6a2 2 0 0 1 2 2v13a3 3 0 0 0-3-2H4zM20 5h-6a2 2 0 0 0-2 2v13a3 3 0 0 1 3-2h5z"/></svg><strong>{r.label}</strong><svg className="cfm-external" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></a>)}</div><a className="cfm-source" href={officialSchedule} target="_blank" rel="noopener noreferrer">Official Come, Follow Me schedule <svg className="cfm-external" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></a></section>
 <section className="sheet stack"><h2>Reflect & apply</h2><p>These original open-ended ideas are for personal study, not quiz answers.</p><ol className="cfm-prompts">{guide.reflection.map(p=><li key={p}>{p}</li>)}</ol></section>
 <section className="sheet stack"><h2>Ready to play?</h2><p>Find a live opponent or group. Your study time does not earn game scores.</p><Link className="cfm-match" href={"/match?quiz="+guide.id}>Find match →</Link></section>
 </main></>;
}
