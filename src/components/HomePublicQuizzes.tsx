"use client";
import {useEffect,useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
import {publicQuizTopic} from "@/lib/publicQuizTopics";
import "./home-public-quizzes.css";
type Entry={code:string;title:string;count:number;access:string;topic?:string;subject?:string;description?:string};
function summary(q:Entry){
 const supplied=q.description?.trim();
 if(supplied)return supplied.length>130?supplied.slice(0,127).trimEnd()+"…":supplied;
 const parts=q.title.split(/\s+\|\s+|\s+•\s+/u);
 const detail=parts.slice(1).join(" · ");
 return detail?"Practice "+detail+".":`Explore this topic in a ${q.count}-question public quiz.`;
}
export function HomePublicQuizzes(){
 const [items,setItems]=useState<Entry[]|null>(),[attempt,retry]=useState(0);
 const [topic,setTopic]=useState(""),[search,setSearch]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{try{
   const {data,error}=await createBrowserSupabaseClient().rpc("quest_access",{op:"library",args:{}}).abortSignal(controller.signal);
   if(error||!Array.isArray(data))throw Error();
   if(!controller.signal.aborted)setItems(data.filter((q:Entry)=>q.access==="public"&&typeof q.title==="string"&&typeof q.code==="string"));
  }catch{if(!controller.signal.aborted)setItems(null)}})();
  return()=>controller.abort();
 },[attempt]);
 const topics=useMemo(()=>[...new Set((items??[]).map(publicQuizTopic))], [items]);
 const filtered=useMemo(()=>(items??[]).filter(q=>(!topic||publicQuizTopic(q)===topic)&&
  (q.title+" "+publicQuizTopic(q)).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())),[items,topic,search]);
 return <section className="home-public" aria-labelledby="home-public-title">
  <header className="home-public-head"><div><span>QUIZ LIBRARY</span><h2 id="home-public-title">Public quizzes</h2><p>Pick a quiz to study or play with others.</p></div>
   <a href="/library">View library →</a></header>
  {items===undefined?<p role="status">Loading public quizzes…</p>:items===null?<p role="status">Couldn’t load quizzes. <button onClick={()=>{setItems(undefined);retry(a=>a+1)}}>Try again</button></p>:!items.length?<p>No public quizzes yet.</p>:<>
   <div className="home-public-filters">
    <div className="home-public-topics" role="group" aria-label="Filter by topic">
     <button type="button" aria-pressed={!topic} onClick={()=>setTopic("")}>All topics</button>
     {topics.map(t=><button type="button" key={t} aria-pressed={topic===t} onClick={()=>setTopic(t)}>{t}</button>)}
    </div>
    <label className="home-public-search"><span>Search quizzes</span><input type="search" placeholder="Search by title or topic" value={search} onChange={e=>setSearch(e.target.value)}/></label>
   </div>
   <div className="home-public-grid" role="group" aria-label="Public quiz cards" tabIndex={filtered.length>6?0:undefined}>
    {filtered.map(q=><article className="home-public-card" key={q.code}>
     <div className="home-public-tag"><span aria-hidden="true">✦</span> {publicQuizTopic(q)}</div>
     <h3>{q.title}</h3><p>{summary(q)}</p>
     <small>{q.count} {q.count===1?"question":"questions"}</small>
     <div className="home-public-actions">
      <a href={"/study/"+encodeURIComponent(q.code)}>Study guide</a>
      <a className="try-quiz" href={"/?"+new URLSearchParams({hub:"hero",mode:"classic",quiz:q.code}).toString()+"#game-hub"}>Try quiz →</a>
     </div>
    </article>)}
    {!filtered.length&&<p role="status">No quizzes match these filters.</p>}
   </div>
  </>}
 </section>;
}
