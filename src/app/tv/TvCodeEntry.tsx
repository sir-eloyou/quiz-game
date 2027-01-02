"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
export default function TvCodeEntry(){
 const [code,setCode]=useState("");const router=useRouter();
 return <form className="stack" onSubmit={e=>{e.preventDefault();if(/^\d{6}$/.test(code))router.push("/tv/"+code)}}>
  <label>TV code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
   value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="123456" required/></label>
  <button className="primary" disabled={code.length!==6}>Open TV</button>
 </form>;
}
