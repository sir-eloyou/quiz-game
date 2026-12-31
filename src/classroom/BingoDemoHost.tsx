"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {db} from "./model";

export function BingoDemoHost(){
 const router=useRouter(),busyRef=useRef(false);
 const [teams,setTeams]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function create(){
  if(busyRef.current)return;
  busyRef.current=true;setBusy(true);setError("");
  try{
   const {data,error}=await db().rpc("host_bingo_demo",{teams}).abortSignal(AbortSignal.timeout(12000));
   if(error)throw Error(error.message);
   if(typeof data!=="string"||!/^\d{7}$/.test(data))throw Error("Could not confirm the demo room. Check your connection.");
   router.push("/room/"+data);
  }catch(e){setError((e as Error).message);busyRef.current=false;setBusy(false)}
 }
 return <main className="sheet stack" style={{maxWidth:640,margin:"2rem auto"}}>
  <a href="/demos">← Demo library</a><small>SHARED PRACTICE ROOM</small><h1>Host Scripture Bingo</h1>
  <p>Run a 20-question demo with real players on different devices. Share the game code after creating the room. Players can join as guests.</p>
  <div className="line" role="group" aria-label="Bingo grouping">{[0,2].map(n=><button key={n} type="button" disabled={busy} aria-pressed={teams===n} onClick={()=>setTeams(n)}>{n?"Two teams":"Individual"}</button>)}</div>
  <p>{teams?"Each team shares one card. At least half must answer correctly for a draw.":"Each player gets two fixed cards. Correct answers earn a draw."}</p>
  <small>Practice only. No real grades, coins or rewards are changed. Open Spectator TV from the host room.</small>
  <button className="primary" type="button" disabled={busy} onClick={()=>void create()}>{busy?"Creating room…":"Create shared demo room →"}</button>
  {error&&<p role="alert">{error}</p>}
  <a href="/demo/bingo/join">Join an existing demo instead →</a>
 </main>;
}
