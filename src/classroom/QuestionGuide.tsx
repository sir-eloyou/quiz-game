"use client";
import {useId,useRef,useState,type ReactNode} from "react";
import type {Kind} from "./model";
import "./question-guide.css";

type Guide={title:string;learner:string;teacher:string};
export const questionGuides:Record<Kind,Guide>={
 "Multiple choice":{title:"Choose one",learner:"Tap one answer, then Submit answer.",teacher:"Enter the choices and mark exactly one correct answer."},
 "True / false":{title:"True or false?",learner:"Decide whether the statement is true or false, then submit.",teacher:"Write a statement and mark True or False as correct."},
 "Multiple select":{title:"Choose all that apply",learner:"Tap every correct answer. Tap again to deselect, then submit.",teacher:"Mark at least two correct choices; students can select more than one."},
 "Type answer":{title:"Type your answer",learner:"Enter a short answer in the box, then submit.",teacher:"Enter the accepted answers, separating alternatives with |."},
 "Puzzle":{title:"Put in order",learner:"Tap items from first to last. Tap a selected item to undo it, or Restart.",teacher:"Enter choices in the correct sequence. The student sees them shuffled."},
 "Image quiz":{title:"Look and choose",learner:"Look carefully at the picture, choose one answer and submit.",teacher:"Add a question picture and mark exactly one correct choice."},
 "Poll":{title:"Cast your vote",learner:"Pick the option that best matches your opinion. There is no right or wrong answer.",teacher:"Add voting options. Poll responses are ungraded."},
 "Matching":{title:"Match the pairs",learner:"Choose the matching answer beside each item. Use each answer once, then submit.",teacher:"Write a distinct matching pair for each choice."},
 "Pin image":{title:"Find the spot",learner:"Tap the correct location on the picture. You can adjust your marker before submitting.",teacher:"Upload a picture, then tap the correct target on the image."},
 "Word cloud":{title:"Share a word",learner:"Type a short word or phrase and submit. Responses build a shared word cloud.",teacher:"Write an open-ended prompt. Word cloud responses are ungraded."},
};
export default function QuestionGuide({kind,teacher=false,timed=false,children}:{kind:Kind;teacher?:boolean;timed?:boolean;children?:ReactNode}){
 const [open,setOpen]=useState(false),uid=useId(),button=useRef<HTMLButtonElement>(null),g=questionGuides[kind];
 const label=teacher?"Question type guide":"How to play";
 return <section className="qguide" aria-label={label+" "+kind} onKeyDown={e=>{
   if(e.key==="Escape"&&open){e.preventDefault();e.stopPropagation();setOpen(false);button.current?.focus();}
 }}>
   <div className="qguide-header">
     {children}
     <button ref={button} className="qguide-icon" type="button" aria-label={label} title={label} aria-expanded={open} aria-controls={uid} onClick={()=>setOpen(v=>!v)}>
       <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
         <circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.7 2.7 0 1 1 4.1 2.3c-.9.6-1.4 1.1-1.4 2.2"/><path d="M12 17h.01"/>
       </svg>
     </button>
   </div>
   <div id={uid} className="qguide-panel" hidden={!open}>
     <strong>{g.title}</strong>
     <p>{teacher?g.teacher:g.learner}</p>
     {timed&&<small>The live timer continues while you read this guide.</small>}
   </div>
 </section>;
}
