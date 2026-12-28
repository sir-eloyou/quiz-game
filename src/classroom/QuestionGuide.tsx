"use client";
import {WordGrid} from "./WordSearch";
import {useId,useState} from "react";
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
export default function QuestionGuide({kind,teacher=false,timed=false,compact=false}:{kind:Kind;teacher?:boolean;timed?:boolean;compact?:boolean}){
 const [open,setOpen]=useState(false),uid=useId(),g=questionGuides[kind];
 if(compact)return <div className="student-question-guide"><button type="button" aria-label={"How to play "+kind} title={"How to play "+kind} aria-expanded={open} aria-controls={uid} onClick={()=>setOpen(!open)}>?</button>{open&&<div id={uid} role="status"><strong>{g.title}</strong><p>{g.learner}</p></div>}</div>;
 return <section className="qguide" aria-label={"How to play "+kind}>
   <div className="qguide-summary"><div className="qguide-step" aria-hidden="true">?</div><div><small>{teacher?"Question type guide":"How to play"}</small><strong>{g.title}</strong><p>{teacher?g.teacher:g.learner}</p></div></div>
   <button className="qguide-toggle" type="button" aria-expanded={open} aria-controls={uid} onClick={()=>setOpen(!open)}>{open?"Close practice example":"Try a practice example"}</button>
   {timed&&open&&<small>The live timer continues while you practise.</small>}
   {open&&<div id={uid}><Practice key={kind} kind={kind}/></div>}
 </section>;
}
