"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import "./spectator-share.css";

export function SpectatorShare({link,busy,notice,onToggle,local=false,ended=false,anonymous=false,displayQuestion,onQuestionChange,onRevoke}:{link:string;busy:boolean;notice:string;onToggle:()=>void;local?:boolean;ended?:boolean;anonymous?:boolean;displayQuestion?:boolean;onQuestionChange?:(value:boolean)=>void;onRevoke?:()=>void}){
  const [copied,say]=useState("");
  return <details className="spectator-share">
    <summary><span aria-hidden="true">📺</span><strong>Spectator TV</strong><span className="tv-share-chip">{link?"Link enabled":"Watch & share"}</span></summary>
    <div className="spectator-share-body">
      <p>{local?"Demo display only · Opens in another tab in this same browser. No real room, remote feed or QR required.":anonymous?"Share a revocable read-only display of heroes and released game scores. TVs show anonymous player numbers, not names, grades or answers; current question text is hidden unless you explicitly allow it.":"Anyone with the link can see chosen nicknames, heroes and released game scores. You can disable the link; it also expires automatically."}</p>
      {onQuestionChange&&<label className="spectator-opt-in"><input type="checkbox" checked={!!displayQuestion} disabled={busy||!!link} onChange={e=>onQuestionChange(e.target.checked)}/><span>Show current question text on TV <small>Only enable for questions safe for everyone watching. No answer keys, options, class data or private media are shared. Disable the watch link to change this choice.</small></span></label>}
      {link&&<>
        {!local&&<QRCodeSVG value={link} size={176} marginSize={4} title="Scan to watch the read-only TV display"/>}
        <label className="spectator-input">Watch link<input readOnly aria-label="Watch link" value={link} onFocus={e=>e.target.select()}/></label>
        <div className="spectator-actions"><button type="button" className="spectator-action" onClick={async()=>{try{await navigator.clipboard.writeText(link);say("Watch link copied!");}catch{say("Select and copy the watch link above.");}}}><span aria-hidden="true">⧉</span> Copy watch link</button><a className="spectator-action spectator-open" href={link} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">↗</span> Open TV</a></div>
      </>}
      <button type="button" className={link?"spectator-action tv-revoke":"spectator-action spectator-open"} disabled={busy||(!link&&ended)} onClick={()=>{say("");onToggle();}}>{busy?"Working…":link?"Disable watch link":"Get TV link"}</button>
      {!link&&onRevoke&&<button type="button" className="spectator-action tv-revoke" disabled={busy} onClick={onRevoke}>Revoke any active TV link</button>}
      <span role="status" aria-live="polite">{notice||copied}</span>
    </div>
  </details>
}
