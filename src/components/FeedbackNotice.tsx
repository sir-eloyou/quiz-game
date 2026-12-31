"use client";
import type {ReactNode} from "react";
import "./feedback-notice.css";
export type FeedbackTone="success"|"warning"|"error"|"info";
const labels:Record<FeedbackTone,string>={success:"Success",warning:"Warning",error:"Action failed",info:"Information"};
export function FeedbackNotice({tone,message,onDismiss,children}:{tone:FeedbackTone;message:string;onDismiss?:()=>void;children?:ReactNode}){
 const paths:Record<FeedbackTone,string>={
  success:"M5 12l4 4L19 6",warning:"M12 3L2.5 20h19L12 3zm0 6v5m0 3v.5",
  error:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5v5m0 3v.5",
  info:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 8v5m0-9v.5"
 };
 return <div className="cq-feedback" data-tone={tone} role={tone==="error"?"alert":"status"} aria-atomic="true">
  <span className="cq-feedback-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d={paths[tone]}/></svg></span>
  <div className="cq-feedback-copy"><strong>{labels[tone]}</strong><p>{message}</p>{children&&<div className="cq-feedback-actions">{children}</div>}</div>
  {onDismiss&&<button type="button" className="cq-feedback-dismiss" onClick={onDismiss} aria-label="Dismiss notification">×</button>}
 </div>;
}
