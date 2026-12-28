"use client";
import {useId,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import type {Kind} from "./model";
import "./question-guide.css";

type Guide={title:string;learner:string;teacher:string;prompt:string;choices?:string[];correct?:string[];pairs?:[string,string][]};
export const questionGuides:Record<Kind,Guide>={
 "Multiple choice":{title:"Choose one",learner:"Tap one answer, then Submit answer.",teacher:"Enter the choices and mark exactly one correct answer.",prompt:"Which animal can fly?",choices:["Cat","Bird","Fish"],correct:["Bird"]},
 "True / false":{title:"True or false?",learner:"Decide whether the statement is true or false, then submit.",teacher:"Write a statement and mark True or False as correct.",prompt:"The Sun is a star.",choices:["True","False"],correct:["True"]},
 "Multiple select":{title:"Choose all that apply",learner:"Tap every correct answer. Tap again to deselect, then submit.",teacher:"Mark at least two correct choices; students can select more than one.",prompt:"Which are fruits?",choices:["Apple","Carrot","Banana","Potato"],correct:["Apple","Banana"]},
 "Type answer":{title:"Type your answer",learner:"Enter a short answer in the box, then submit.",teacher:"Enter the accepted answers, separating alternatives with |.",prompt:"Type the number after 3.",correct:["4","four"]},
 "Puzzle":{title:"Put in order",learner:"Tap items from first to last. Tap a selected item to undo it, or Restart.",teacher:"Enter choices in the correct sequence. The student sees them shuffled.",prompt:"Put these numbers from smallest to largest.",choices:["3","1","2"],correct:["1","2","3"]},
 "Image quiz":{title:"Look and choose",learner:"Look carefully at the picture, choose one answer and submit.",teacher:"Add a question picture and mark exactly one correct choice.",prompt:"Which shape is shown?",choices:["Square","Triangle","Circle"],correct:["Triangle"]},
 "Poll":{title:"Cast your vote",learner:"Pick the option that best matches your opinion. There is no right or wrong answer.",teacher:"Add voting options. Poll responses are ungraded.",prompt:"Which activity sounds fun today?",choices:["Read","Draw","Play"]},
 "Matching":{title:"Match the pairs",learner:"Choose the matching answer beside each item. Use each answer once, then submit.",teacher:"Write a distinct matching pair for each choice.",prompt:"Connect the animal to its sound.",pairs:[["Cat","Meow"],["Dog","Bark"]]},
 "Pin image":{title:"Find the spot",learner:"Tap the correct location on the picture. You can adjust your marker before submitting.",teacher:"Upload a picture, then tap the correct target on the image.",prompt:"Tap the green star."},
 "Word search":{title:"Trace the answer",learner:"Drag across the letters, then submit. For multiple words, find them in any order.",teacher:"Add comma-separated answers. Easy is 6×6 across and down, Medium adds diagonals at 8×8. Hard and Expert allow reverse words at 10×10 and 12×12.",prompt:"Find the red planet.",correct:["MARS"]},
 "Word cloud":{title:"Share a word",learner:"Type a short word or phrase and submit. Responses build a shared word cloud.",teacher:"Write an open-ended prompt. Word cloud responses are ungraded.",prompt:"Name a favorite color."}
};

export default function QuestionGuide({kind,teacher=false,timed=false,host=false,instant=false}:{kind:Kind;teacher?:boolean;timed?:boolean;host?:boolean;instant?:boolean}) {
 const [open,setOpen]=useState(false),uid=useId(),g=questionGuides[kind];
 const button=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null),close=useRef<HTMLButtonElement>(null);
 const [position,setPosition]=useState<{left:number;top:number;maxHeight:number}>({left:8,top:8,maxHeight:200});
 const accessibleName=(teacher?"Question type guide ":"How to play ")+kind;
 function dismiss(restore=true){setOpen(false);if(restore)button.current?.focus();}
 useLayoutEffect(()=>{
   if(!open)return;
   function positionPopup(){
     const anchor=button.current;if(!anchor||!popup.current)return;
     const a=anchor.getBoundingClientRect();
     if(a.bottom<0||a.top>innerHeight){setOpen(false);return;}
     const row=anchor.closest(".qguide-anchor-row")?.getBoundingClientRect()||a;
     const width=Math.min(310,innerWidth-16);
     const above=Math.max(0,row.top-14),below=Math.max(0,innerHeight-row.bottom-14);
     const desired=popup.current.scrollHeight+4;
     const showAbove=below<desired&&above>below;
     const height=Math.min(desired,showAbove?above:below);
     const top=showAbove?Math.max(8,row.top-8-height):Math.max(8,Math.min(row.bottom+6,innerHeight-8-height));
     setPosition({left:Math.max(8,Math.min(a.left,innerWidth-width-8)),top,maxHeight:Math.max(70,showAbove?above:below)});
   }
   positionPopup();close.current?.focus({preventScroll:true});
   const key=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();dismiss();}else if(event.key==="Tab"&&popup.current?.contains(document.activeElement)){event.preventDefault();dismiss();}};
   const outside=(event:PointerEvent)=>{const target=event.target as Node|null;if(target&&!popup.current?.contains(target)&&!button.current?.contains(target))dismiss(false);};
   document.addEventListener("keydown",key,true);document.addEventListener("pointerdown",outside,true);
   window.addEventListener("resize",positionPopup);window.addEventListener("scroll",positionPopup,true);
   return()=>{document.removeEventListener("keydown",key,true);document.removeEventListener("pointerdown",outside,true);window.removeEventListener("resize",positionPopup);window.removeEventListener("scroll",positionPopup,true);};
 },[open]);
 return <span className="qguide-inline"><button ref={button} type="button" className="qguide-icon" aria-label={accessibleName} title={accessibleName} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?uid:undefined} onClick={()=>open?dismiss():setOpen(true)}><span aria-hidden="true">?</span></button>
   {open&&createPortal(<div ref={popup} id={uid} className="qguide-popup" role="dialog" aria-label={accessibleName} style={position}>
      <div className="qguide-popup-header"><strong>{teacher?"Question type guide":host?"Host guidance":"How to play"}</strong><button ref={close} type="button" aria-label="Close guide" onClick={()=>dismiss()}>×</button></div>
      <b>{g.title}</b><p>{teacher?g.teacher:instant?"Tap one answer. Your choice is submitted immediately.":g.learner}</p>
      {host&&<small>Participants answer on their own devices. Reveal answers only when ready.</small>}
      {timed&&<small>The timer keeps running while this guide is open.</small>}
   </div>,document.body)}
 </span>;
}
