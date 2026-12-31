"use client";
import {useState,useRef} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {parseJoinEntry} from "@/lib/joinEntry";
import {resolveShortCode,UUID_CODE} from "@/lib/shortCodes";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";

export function JoinCodeEntry({initialValue="",hero, signedIn}:{initialValue?:string;hero?:string;signedIn:boolean}){
 const router=useRouter(),pending=useRef(false);
 const [value,setValue]=useState(initialValue),[busy,setBusy]=useState(false),[error,setError]=useState("");
 function game(code:string){
  const params=new URLSearchParams({code,play:"1"});
  if(hero)params.set("hero",hero);
  router.push("/join?"+params.toString());
 }
 function library(kind:"quiz"|"invite",id:string){router.push("/library#"+kind+"="+encodeURIComponent(id));}
 async function submit(e:React.FormEvent){
  e.preventDefault();if(pending.current)return;
  const entry=parseJoinEntry(value,location.origin);
  if(!entry){setError("Enter a valid game code, quiz code, or Covenant Quest invite link.");return;}
  pending.current=true;setBusy(true);setError("");
  try{
   if(entry.kind==="room"){game(entry.value);return;}
   if(entry.kind==="invite"){library("invite",entry.value);return;}
   if(entry.kind==="quiz"&&UUID_CODE.test(entry.value)){library("quiz",entry.value);return;}
   if(entry.kind==="short"){
    // A game code takes precedence when both namespaces contain the same code.
    try{game(await resolveShortCode(entry.value,"game"));return;}catch{}
    library("quiz",await resolveShortCode(entry.value,"quiz"));return;
   }
   if(entry.kind==="quiz"){library("quiz",await resolveShortCode(entry.value,"quiz"));return;}
   // Bare UUIDs may be public/private quiz IDs or class invites. Ask the
   // existing access-controlled quiz endpoint first; never accept an invite here.
   const {data,error:lookupError}=await createBrowserSupabaseClient().rpc("quest_access",{op:"open",args:{code:entry.value}}).abortSignal(AbortSignal.timeout(8000));
   if(!lookupError&&data&&typeof data==="object"){library("quiz",entry.value);return;}
   if(lookupError&&!["P0001","42501","22023","PGRST116"].includes(lookupError.code)){
    throw Error("Could not check this code right now. Please try again.");
   }
   if(!signedIn){
    router.push("/login?next="+encodeURIComponent("/join?code="+entry.value+"&entry=1"));return;
   }
   // The invitation screen requires an explicit acceptance and validates it
   // server-side. An invalid or inaccessible code cannot join a class.
   library("invite",entry.value);
  }catch{setError("Code unavailable. Check it and try again.");}
  finally{pending.current=false;setBusy(false);}
 }
 return <section className="join-panel animate-pop rounded-3xl border border-white/10 bg-stage-800/80 p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
  <p className="font-display text-sm font-semibold tracking-widest text-sun-400 uppercase">Player join</p>
  <h1 className="mt-2 font-display text-3xl font-bold text-white">Join a game</h1>
  <p className="mt-2 text-white/70">Enter your game code, quiz code, or class invite link. We’ll take you to the right place.</p>
  <form className="mt-6 space-y-4" onSubmit={submit}>
   <label className="block"><span className="mb-1.5 block text-sm font-bold text-white/80">Game code</span>
    <input type="text" value={value} onChange={e=>{setValue(e.target.value);setError("");}} maxLength={400} autoComplete="off" spellCheck={false}
     placeholder="Enter code or paste link" aria-describedby="join-code-help" aria-invalid={!!error}
     className="w-full rounded-2xl border-2 border-white/10 bg-stage-900/70 px-4 py-3.5 text-base text-white placeholder-white/35 outline-none focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"/>
   </label>
   <small id="join-code-help" className="block text-white/60">Public quizzes and private invitations are checked automatically.</small>
   {error&&<p role="alert" className="rounded-xl border border-red-400/60 bg-red-950/60 px-4 py-3 text-white">{error}</p>}
   <button disabled={busy||!value.trim()} className="w-full rounded-2xl bg-sun-400 px-5 py-3.5 font-display text-lg font-bold text-stage-900 shadow-[0_5px_0_#b57f00] disabled:opacity-70">{busy?"Checking code…":"Continue"}</button>
  </form>
  <p className="mt-6 text-center text-sm text-white/55"><Link href="/" className="underline underline-offset-4">Back to home</Link></p>
 </section>;
}
