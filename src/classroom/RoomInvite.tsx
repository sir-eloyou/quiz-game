"use client";
import {useEffect,useRef,useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import "./room-invite.css";

function InviteIcon({kind}:{kind:"pin"|"link"}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={kind==="pin"?"M9 9h11v12H9zM5 15H4V3h11v2":"M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-3 3m3 5a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l3-3"}/></svg>;
}
export function RoomInvite({code,origin}:{code:string;origin:string}){
 const url=origin+"/join?code="+encodeURIComponent(code),host=new URL(origin).host;
 const [copied,setCopied]=useState<"pin"|"link"|null>(null),[fallback,setFallback]=useState<"pin"|"link"|null>(null);
 const field=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(fallback){field.current?.focus();field.current?.select()}},[fallback]);
 useEffect(()=>{if(!copied)return;const id=setTimeout(()=>setCopied(null),2200);return()=>clearTimeout(id)},[copied]);
 async function copy(kind:"pin"|"link"){
  setFallback(null);
  try{await navigator.clipboard.writeText(kind==="pin"?code:url);setCopied(kind)}
  catch{setCopied(null);setFallback(kind)}
 }
 return <section className="host-room-invite" aria-label="Live game invitation">
  <div className="host-invite-main">
   <p className="host-invite-eyebrow">LIVE GAME PIN</p>
   <h1 className="host-invite-code">{code}</h1>
   <p className="host-invite-desc">Players join at <b>{host}/join</b></p>
   <div className="host-invite-actions">
    <button type="button" onClick={()=>void copy("pin")} aria-label="Copy live game PIN"><InviteIcon kind="pin"/>{copied==="pin"?"PIN copied":"Copy PIN"}</button>
    <button type="button" className="primary" onClick={()=>void copy("link")} aria-label="Copy invite link"><InviteIcon kind="link"/>{copied==="link"?"Link copied":"Copy invite link"}</button>
   </div>
   <p className="host-invite-status" role="status">{copied?copied==="pin"?"Game PIN copied.":"Invite link copied.":fallback?"Copy the selected text manually.":""}</p>
   {fallback&&<input className="host-invite-copy-field" aria-label={fallback==="pin"?"Game PIN to copy":"Invite link to copy"} readOnly ref={field} value={fallback==="pin"?code:url} onClick={e=>e.currentTarget.select()}/>}
  </div>
  <div className="host-invite-qr"><QRCodeSVG value={url} size={148} marginSize={4} title="Scan to join this room"/><small>SCAN TO JOIN</small></div>
 </section>;
}
