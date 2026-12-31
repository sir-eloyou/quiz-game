"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {rpc} from "./model";
export function BingoPublicHost({code}:{code:string}){
 const router=useRouter(),running=useRef(false);
 const [teams,setTeams]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function create(){
  if(running.current)return;
  running.current=true;setBusy(true);setError("");
  try{
   const room=await rpc<string>("host_public_bingo",{edition:code,teams});
   if(!/^\d{7}$/.test(room))throw Error("Could not create the Bingo lobby.");
   router.push("/room/"+room);
  }catch(e){setError((e as Error).message);running.current=false;setBusy(false);}
 }
 return <main className="sheet stack" style={{maxWidth:620,margin:"2rem auto"}}>
  <a href={"/library#quiz="+encodeURIComponent(code)}>← Back to public quiz</a>
  <small>PUBLIC LIBRARY · HOST</small><h1>Scripture Bingo</h1>
  <p>Host this approved public quiz. Correct answers earn points; Bingo lines decide the winners.</p>
  <div className="line" role="group" aria-label="Bingo grouping">
   {[0,2,3,4].map(n=><button key={n} type="button" disabled={busy} aria-pressed={teams===n} onClick={()=>setTeams(n)}>{n?n+" teams":"Individual"}</button>)}
  </div>
  <p>{teams?"Each team shares a card. At least half must answer correctly to draw.":"Each player gets two fixed cards. A signed-in player can reserve a third for 5 Public Coins before starting."}</p>
  <small>Eligible winners receive 50 Public Coins each, subject to existing reward limits. No coins are charged by creating the lobby.</small>
  <button className="primary" disabled={busy} onClick={()=>void create()}>{busy?"Creating lobby…":"Create Bingo lobby →"}</button>
  {error&&<p role="alert">{error}</p>}
 </main>;
}
