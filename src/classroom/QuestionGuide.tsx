"use client";
import {WordGrid} from "./WordSearch";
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
 "Speed Hunt":{title:"Race the clock",learner:"Trace as many target words as possible. Each correct word scores. Find all for a correct grade.",teacher:"Give a category clue. Set 2–6 target words and a timer.",prompt:"Find MARS.",correct:["MARS"]},
 "Mystery Word":{title:"Solve the clue",learner:"Use the clue to fill the hidden letters.",teacher:"Write a clue for one word and add an optional hint.",prompt:"Which planet is red?",correct:["mars"]},
 "Word Scramble":{title:"Rebuild the word",learner:"Tap the letters in order. Undo removes one letter.",teacher:"Enter one word to shuffle and a clue.",prompt:"Unscramble the red planet.",choices:["R","S","A","M"],correct:["M","A","R","S"]},
 "Memory Match":{title:"Find the pairs",learner:"Flip two cards at a time. Match all pairs, then submit.",teacher:"Enter 2–6 labels. Each appears twice.",prompt:"Which two cards match?",choices:["1 · Sun","2 · Moon","3 · Sun"],correct:["1 · Sun","3 · Sun"]},
 "Word search":{title:"Trace the answer",learner:"Drag across the letters, then submit. For multiple words, find them in any order.",teacher:"Add comma-separated answers. Easy is 6×6 across and down, Medium adds diagonals at 8×8. Hard and Expert allow reverse words at 10×10 and 12×12.",prompt:"Find the red planet.",correct:["MARS"]},
 "Word cloud":{title:"Share a word",learner:"Type a short word or phrase and submit. Responses build a shared word cloud.",teacher:"Write an open-ended prompt. Word cloud responses are ungraded.",prompt:"Name a favorite color."}
};
function Practice({kind}: {kind:Kind}){
 const g=questionGuides[kind], [values,set]=useState<string[]>([]),[feedback,result]=useState("");
 const uid=useId();
 const puzzle=kind==="Puzzle"||kind==="Word Scramble",multi=kind==="Multiple select"||kind==="Memory Match",match=kind==="Matching",typed=kind==="Mystery Word"||kind==="Type answer"||kind==="Word cloud",pin=kind==="Pin image";
 const ready=match?values.filter(Boolean).length===g.pairs?.length:puzzle?values.length===g.choices?.length:!!values[0]?.trim();
 function change(next:string[]){set(next);result("");}
 function submit(){
  if(!ready)return;
  let good=true;
  if(pin)good=values[0]==="star";
  else if(match)good=g.pairs?.every((p,i)=>values[i]===p[1])??false;
  else if(kind==="Mystery Word"||kind==="Type answer")good=g.correct?.includes(values[0].trim().toLowerCase())??false;
  else if(g.correct)good=puzzle?values.join("|")===g.correct.join("|"):values.length===g.correct.length&&g.correct.every(x=>values.includes(x));
  result(good?(kind==="Poll"||kind==="Word cloud"?"Practice response recorded!":"Correct! You’re ready to try the real question."):"Not quite. Try again — this is only practice.");
 }
 return <div className="qguide-practice">
   <strong className="qguide-example">Practice only · no score</strong><p className="qguide-prompt">{g.prompt}</p>
   {kind==="Image quiz"&&<svg className="qguide-shape" viewBox="0 0 120 78" role="img" aria-label="A geometric shape"><path d="M60 8L108 69H12Z" fill="#D6F783" stroke="#E7FBB5" strokeWidth="3"/></svg>}
   {(kind==="Speed Hunt"||kind==="Word search")&&<WordGrid board={{size:6,count:1,letters:"PLANETXMARSQFLOWERBRIGHTROCKETSATURN"}} selected={values} change={change}/>}
   {typed&&<label htmlFor={uid}>Practice response<input id={uid} value={values[0]||""} maxLength={120} onChange={e=>change([e.target.value])} placeholder="Type here"/></label>}
   {pin&&<div className="qguide-pin" role="group" aria-label="Practice picture: select a location">
    {[["circle","●"],["star","★"],["square","■"]].map(([key,icon])=><button key={key} type="button" aria-label={"Select "+key} aria-pressed={values[0]===key} onClick={()=>change([key])}><span className={"pin-"+key}>{icon}</span></button>)}
   </div>}
   {match&&<div className="qguide-match">{g.pairs?.map(([left],i)=><label key={left}>{left}<select aria-label={"Match "+left} value={values[i]||""} onChange={e=>{const n=[...values];n[i]=e.target.value;change(n);}}><option value="">Choose pair</option>{g.pairs?.slice().reverse().map(([,right])=><option key={right} disabled={values.includes(right)&&values[i]!==right}>{right}</option>)}</select></label>)}</div>}
   {g.choices&&<div className="qguide-options" data-kind={kind} role="group" aria-label="Practice choices">{g.choices.map(item=><button type="button" key={item} aria-pressed={values.includes(item)} onClick={()=>change(puzzle||multi?values.includes(item)?values.filter(x=>x!==item):[...values,item]:[item])}>{puzzle&&values.includes(item)&&<span className="qguide-number">{values.indexOf(item)+1}</span>}{item}</button>)}</div>}
   {puzzle&&<p className="qguide-order">Your sequence: {values.join(" → ")||"Tap the first item"}</p>}
   <div className="qguide-actions"><button type="button" className="primary" disabled={!ready} onClick={submit}>Check practice</button><button type="button" onClick={()=>change([])}>Reset practice</button></div>
   {feedback&&<p role="status" className="qguide-feedback">{feedback}</p>}
 </div>;
}

export default function QuestionGuide({kind,teacher=false,timed=false,host=false,instant=false}:{kind:Kind;teacher?:boolean;timed?:boolean;host?:boolean;instant?:boolean}) {
 const [open,setOpen]=useState(false),uid=useId(),g=questionGuides[kind];
 const button=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null),close=useRef<HTMLButtonElement>(null);
 const [position,setPosition]=useState<{left:number;top:number;maxHeight:number;width:number}>({left:8,top:8,maxHeight:200,width:280});
 const accessibleName=(teacher?"Question type guide ":"How to play ")+kind;
 function dismiss(restore=true){setOpen(false);if(restore)button.current?.focus();}
 useLayoutEffect(()=>{
   if(!open)return;
   function positionPopup(){
     const anchor=button.current;if(!anchor||!popup.current)return;
     const a=anchor.getBoundingClientRect();
     const vv=window.visualViewport;
     const left=vv?.offsetLeft??0,top=vv?.offsetTop??0,w=vv?.width??innerWidth,h=vv?.height??innerHeight;
     if(a.bottom<top||a.top>top+h){setOpen(false);return;}
     const row=anchor.closest(".qguide-anchor-row")?.getBoundingClientRect()||a;
     const width=Math.min(334,w-16);
     const above=Math.max(0,row.top-top-14),below=Math.max(0,top+h-row.bottom-14);
     const desired=popup.current.scrollHeight+4;
     const showAbove=below<desired&&above>below;
     const room=showAbove?above:below;
     const expanded=!!popup.current.querySelector("details[open]");
     const fullPanel=room<116||(expanded&&desired>room&&room<Math.min(420,h-16));
     const maxHeight=Math.min(h-16,fullPanel?h-16:room);
     const height=Math.min(desired,maxHeight);
     const y=fullPanel?top+8:showAbove?Math.max(top+8,row.top-8-height):Math.max(top+8,Math.min(row.bottom+6,top+h-8-height));
     setPosition({left:Math.max(left+8,Math.min(a.left,left+w-width-8)),top:y,maxHeight:Math.min(maxHeight,top+h-8-y),width});
   }
   positionPopup();close.current?.focus({preventScroll:true});
   const key=(event:KeyboardEvent)=>{
     if(event.key==="Escape"){event.preventDefault();event.stopPropagation();dismiss();}
     else if(event.key==="Tab"&&popup.current?.contains(document.activeElement)){
       const focusable=[...popup.current.querySelectorAll<HTMLElement>("button:not(:disabled),summary,input:not(:disabled),select:not(:disabled),a[href],[tabindex='0']")].filter(el=>el.getClientRects().length);
       if((event.shiftKey&&document.activeElement===focusable[0])||(!event.shiftKey&&document.activeElement===focusable.at(-1))){event.preventDefault();dismiss();}
     }
   };
   const outside=(event:PointerEvent)=>{const target=event.target as Node|null;if(target&&!popup.current?.contains(target)&&!button.current?.contains(target))dismiss(false);};
   document.addEventListener("keydown",key,true);document.addEventListener("pointerdown",outside,true);
   window.addEventListener("resize",positionPopup);window.addEventListener("scroll",positionPopup,true);
   const panel=popup.current; panel?.addEventListener("toggle",positionPopup,true);
   window.visualViewport?.addEventListener("resize",positionPopup);window.visualViewport?.addEventListener("scroll",positionPopup);
   return()=>{document.removeEventListener("keydown",key,true);document.removeEventListener("pointerdown",outside,true);window.removeEventListener("resize",positionPopup);window.removeEventListener("scroll",positionPopup,true);panel?.removeEventListener("toggle",positionPopup,true);window.visualViewport?.removeEventListener("resize",positionPopup);window.visualViewport?.removeEventListener("scroll",positionPopup);};
 },[open]);
 return <span className="qguide-inline"><button ref={button} type="button" className="qguide-icon" aria-label={accessibleName} title={accessibleName} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?uid:undefined} onClick={()=>open?dismiss():setOpen(true)}><span aria-hidden="true">?</span></button>
   {open&&createPortal(<div ref={popup} id={uid} className="qguide-popup" role="dialog" aria-label={accessibleName} style={position}>
      <div className="qguide-popup-header"><strong>{teacher?"Question type guide":host?"Host guidance":"How to play"}</strong><button ref={close} type="button" aria-label="Close guide" onClick={()=>dismiss()}>×</button></div>
      <b>{g.title}</b><p>{teacher?g.teacher:instant?"Tap one answer. Your choice is submitted immediately.":g.learner}</p>
      {host&&<small>Participants answer on their own devices. Reveal answers only when ready.</small>}
      {timed&&<small>The timer keeps running while this guide is open.</small>}
      {!timed&&!host&&<details><summary>Try a practice example</summary><Practice kind={kind}/></details>}
   </div>,document.body)}
 </span>;
}
