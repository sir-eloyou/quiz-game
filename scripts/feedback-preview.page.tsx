"use client";
import {useState} from "react";
import {FeedbackNotice} from "@/components/FeedbackNotice";
// Test-only visual fixture; copied into a temporary route by CI.
export default function Preview(){
 const [shown,setShown]=useState(true);
 return <main className="desk feedback-preview" style={{maxWidth:760,margin:"28px auto",display:"grid",gap:14}}>
  <style>{'body:has(.feedback-preview) > .quest-credits{display:none}'}</style>
  <p style={{color:"#a6f3dc",fontWeight:800,letterSpacing:".12em",margin:0}}>COVENANT QUEST · DESIGN PREVIEW</p>
  <h1>Action feedback</h1>
  {shown&&<FeedbackNotice tone="success" message="Quiz deleted." onDismiss={()=>setShown(false)}/>}
  <FeedbackNotice tone="warning" message="Some original quizzes could not load. Refresh to try again."/>
  <FeedbackNotice tone="error" message="Could not delete the quiz. Your quiz was not changed. Please try again."/>
  <FeedbackNotice tone="info" message="Loading your classroom…"/>
 </main>;
}
