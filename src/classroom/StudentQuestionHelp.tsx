"use client";
import {createContext,useContext} from "react";
import type {Kind} from "./model";

type HelpState={open:boolean;panelId:string};
export const StudentQuestionHelpContext=createContext<HelpState|null>(null);
export function useStudentQuestionHelp(){return useContext(StudentQuestionHelpContext);}
export function StudentQuestionHelpButton({kind,open,panelId,toggle}:{kind:Kind;open:boolean;panelId:string;toggle:()=>void}){
 return <button type="button" className="student-question-help-trigger" aria-label={"How to play "+kind} title={"How to play "+kind} aria-expanded={open} aria-controls={panelId} onClick={toggle} onKeyDown={event=>{if(event.key==="Escape"&&open){event.preventDefault();toggle();}}}><span aria-hidden="true">?</span></button>;
}
