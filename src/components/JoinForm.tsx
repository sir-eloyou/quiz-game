"use client";

import { saveSeat, seatToken, saveLinkedSeat } from "@/classroom/recovery";
import { rpc } from "@/classroom/model";
import { linkedRoomRpc,type LinkedRoomPreview,type LinkedRoomJoin } from "@/classroom/linkedRoom";
import { useEffect, useState, useRef, useId } from "react";
import {SHORT_CODE,LEGACY_ROOM,normalizeGameEntry,resolveShortCode} from "@/lib/shortCodes";
import { readLocalLook } from "@/lib/localLook";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import {heroPlay,type HeroPlayOptions} from "@/lib/heroJourney";
import { CharacterPicker } from "@/components/CharacterPicker";
import { CharacterPicture } from "@/components/CharacterPicture";
import { ContinuePlaying } from "./ContinuePlaying";
import {
  freeHeroes,
  characterName,
  isCharacterId,
  characterDefaultColor,
  DEFAULT_LOOK,
  type CharacterLook,
} from "@/lib/characters";



export function JoinForm({
  account, hero,
  initialCode = "", initialLink,
}: {
  account: string; hero?: string;
  initialCode?: string; initialLink?:string;
}) {
  const router = useRouter();
  const [code, setCode] = useState(
    typeof initialCode === "string" ? normalizeGameEntry(initialCode).slice(0,7) : "",
  );
  const [resolved,setResolved]=useState<{input:string;canonical:string|null}>();
  const canonical=LEGACY_ROOM.test(code)?code:resolved?.input===code?resolved.canonical||"":"";
  const resolving=SHORT_CODE.test(code)&&resolved?.input!==code;
  useEffect(()=>{if(!SHORT_CODE.test(code))return;const controller=new AbortController();
    void resolveShortCode(code,"game",controller.signal).then(canonical=>{if(!controller.signal.aborted)setResolved({input:code,canonical})},()=>{if(!controller.signal.aborted)setResolved({input:code,canonical:null})});
    return()=>controller.abort();
  },[code]);
  function changeCode(next:string){if(next!==code){setResolved(undefined);setCode(next);setError(null)}}
  const [admissionCode,setAdmissionCode]=useState("");
  const [admission,setAdmission]=useState<"class"|"guest"|null>(null);
  const [linked,setLinked]=useState<LinkedRoomPreview|null>(null);
  const [verification,setVerification]=useState<"idle"|"checking"|"verified"|"unavailable">("idle");
  const [manual,setManual]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();let active=true;setAdmission(null);setAdmissionCode("");setLinked(null);setVerification("idle");setManual(false);
    if(canonical.length!==7)return()=>{active=false;controller.abort()};
    if(account!=="guest")setVerification("checking");
    void (async()=>{
      const deadline=setTimeout(()=>controller.abort(),15000);
      try{
      const kind=await rpc<"class"|"guest">("room_kind",{code:canonical},controller.signal).catch(()=>"class" as const);
      if(!active)return;
      setAdmission(kind);setAdmissionCode(canonical);
      if(kind!=="class"||account==="guest"){setVerification("idle");return;}
      try{
        const value=await linkedRoomRpc<LinkedRoomPreview>("preview",{code:canonical,...(initialLink?{linkId:initialLink}:{})},controller.signal);
        if(!active)return;
        if(value.eligible!==true||value.roomCode!==canonical||!value.linkId)throw Error("Verification unavailable");
        setLinked(value);setVerification("verified");
        setNickname(n=>n||value.studentName.trim().slice(0,20));setStudent("");setPin("");
      }catch{if(active){setLinked(null);setVerification("unavailable");if(!initialLink)setManual(true);}}
      }finally{clearTimeout(deadline)}
    })();
    return()=>{active=false;controller.abort()};
  },[canonical,account,initialLink]);
  const [student, setStudent] = useState(""),
    [pin, setPin] = useState("");
  const [nickname, setNickname] = useState("");
  const [changed, mark] = useState(false);
  const [look, setLook] = useState<CharacterLook>(
    isCharacterId(hero) && freeHeroes.some((c) => c.id === hero)
      ? { characterId: hero, color: characterDefaultColor(hero), item: "none" }
      : DEFAULT_LOOK,
  );
  useEffect(()=>{const saved=readLocalLook();if(hero&&saved?.characterId===hero&&freeHeroes.some(c=>c.id===hero))setLook(saved)},[hero]);
  const personalEpoch=useRef(0);
  const [personal,setPersonal]=useState<HeroPlayOptions|null>(null),[personalLoading,setPersonalLoading]=useState(false),[personalMessage,setPersonalMessage]=useState("");
  const personalContext=linked&&!manual&&admission==="class"&&account!=="guest"?linked:null;
  const personalKey=personalContext?personalContext.roomCode+":"+personalContext.linkId:"";
  const signed=account!=="guest";
  const [accountMain,setAccountMain]=useState<Pick<HeroPlayOptions,"mainHero">|null>(null),[accountMainLoading,setAccountMainLoading]=useState(false),[customizeOpen,setCustomizeOpen]=useState(false);
  const customizeId=useId();
  useEffect(()=>{
   let active=true;setAccountMain(null);setCustomizeOpen(false);setAccountMainLoading(signed);
   if(!signed)return;
   // Only this account's own current hero; private gear is never used for legacy join.
   void heroPlay(account,"read",{context:"solo"}).then(v=>{if(active)setAccountMain({mainHero:v.mainHero})},()=>{}).finally(()=>{if(active)setAccountMainLoading(false)});
   const client=createBrowserSupabaseClient();
   const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
    if(event==="SIGNED_OUT"||(session?.user&&session.user.id!==account)){active=false;setAccountMain(null);setAccountMainLoading(false);setCustomizeOpen(false)}
   });
   return()=>{active=false;subscription.unsubscribe()};
  },[account,signed]);
  const knownMain=personal&&personalContext?personal.mainHero:accountMain?.mainHero;
  const mainIsFree=!!knownMain&&freeHeroes.some(c=>c.id===knownMain);
  useEffect(()=>{
   if(!personalKey&&accountMain?.mainHero&&freeHeroes.some(c=>c.id===accountMain.mainHero)&&!changed&&!hero){
    const id=accountMain.mainHero;setLook({characterId:id,color:characterDefaultColor(id),item:"none"});
   }
  },[personalKey,accountMain?.mainHero,changed,hero]);
  const previewMainBeforeCode=!!knownMain&&!canonical&&!changed&&!hero&&!personalContext;
  const selectedHero=personal&&personalContext||freeHeroes.some(c=>c.id===look.characterId)?look.characterId:DEFAULT_LOOK.characterId;
  const shownHero=previewMainBeforeCode?knownMain!:selectedHero;
  const freeFallback=!!knownMain&&!mainIsFree&&!!canonical&&!personalContext&&!(canonical.length===7&&verification==="checking");

  useEffect(()=>{
   let active=true;personalEpoch.current++;setPersonal(null);setPersonalMessage("");setPersonalLoading(false);
   if(!personalContext){setLook(old=>freeHeroes.some(c=>c.id===old.characterId)?{characterId:old.characterId,color:old.color,item:old.item,hair:old.hair,outfit:old.outfit,face:old.face}:DEFAULT_LOOK);return()=>{active=false}};
   setPersonalLoading(true);
   const args={context:"class",code:personalContext.roomCode,linkId:personalContext.linkId};
   void heroPlay(account,"read",args).then(v=>{
    if(!active)return;setPersonal(v);
    const choice=isCharacterId(hero)&&v.eligible.includes(hero)?hero:v.selected;
    setLook({characterId:choice,color:characterDefaultColor(choice),item:"none",rewards:Object.values(v.gear??{}).join(",")});
   },()=>{if(active)setPersonalMessage("Personal hero unavailable. You can still use the existing classroom hero.")}).finally(()=>{if(active)setPersonalLoading(false)});
   return()=>{active=false};
  // Code/link identity, rather than a newly created object, controls this read.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[personalKey,account,hero]);
  async function savePersonalChoice(op:"set_main"|"set_class"|"clear_class"){
   if(!personalContext||!personal||personalLoading)return;
   const epoch=personalEpoch.current;setPersonalLoading(true);setPersonalMessage("");
   try{const v=await heroPlay(account,op,{context:"class",code:personalContext.roomCode,linkId:personalContext.linkId,hero:look.characterId});if(epoch!==personalEpoch.current)return;setPersonal(v);
    if(op==="clear_class")setLook({characterId:v.selected,color:characterDefaultColor(v.selected),item:"none",rewards:Object.values(v.gear??{}).join(",")});
    setPersonalMessage(op==="set_main"?"Main Hero saved.":op==="set_class"?"Class hero preference saved.":"This class now follows your Main Hero.");
   }catch(e){if(epoch===personalEpoch.current)setPersonalMessage((e as Error).message)}finally{if(epoch===personalEpoch.current)setPersonalLoading(false)}
  }
  const [submitting, setSubmitting] = useState(false);
  const pendingJoin=useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if(pendingJoin.current)return;
    setError(null);
    const trimmedCode = canonical;
    const trimmedName = nickname.trim();
    // Legacy admission is free-only. Never forward a private linked hero/gear after a context change.
    const legacyLook:CharacterLook=freeHeroes.some(c=>c.id===look.characterId)?{characterId:look.characterId,color:look.color,item:look.item,hair:look.hair,outfit:look.outfit,face:look.face}:DEFAULT_LOOK;
    if (!LEGACY_ROOM.test(trimmedCode)) {
      setError(SHORT_CODE.test(code)?"Code unavailable. Check the code and try again.":"Enter a 6-character game code or an existing 6- or 7-digit code.");
      return;
    }
    if (trimmedName.length < 1 || trimmedName.length > 20) {
      setError("Nickname must be 1 to 20 characters.");
      return;
    }
    if(trimmedCode.length===7&&(admissionCode!==trimmedCode||!admission)){setError("Checking game code. Please wait.");return;}
    pendingJoin.current=true;setSubmitting(true);
    try {
      if (trimmedCode.length === 7) {
        const kind=admission;
        if(kind==="class"&&linked?.roomCode===trimmedCode&&!manual){
          const seat=await linkedRoomRpc<LinkedRoomJoin>("join",{code:trimmedCode,linkId:linked.linkId,name:trimmedName,look:personal?{characterId:look.characterId,color:look.color,item:"none"}:legacyLook,restore:personal?false:!changed&&!hero,...(personal&&personal.eligible.includes(look.characterId)?{personalHero:look.characterId}:{})});
          if(!seat.ok||seat.linkId!==linked.linkId)throw Error("Linked classroom access unavailable.");
          saveLinkedSeat(trimmedCode,seat.linkId,account);
          router.push("/room/"+trimmedCode+"?student=1");return;
        }
        if(kind==="class"&&account!=="guest"&&!manual&&verification==="checking")throw Error("Checking linked class. Please wait.");
        if(kind==="class"&&initialLink&&!manual)throw Error("This room could not be verified for your selected class. Use Student ID and PIN instead.");
        if(kind==="class"&&(!student.trim()||!pin.trim()))throw Error("Enter your class student ID and PIN.");
        if(kind==="guest"&&seatToken(trimmedCode,account)){
          router.push("/room/"+trimmedCode+"?student=1");return;
        }
        const token = await rpc<string>("join", {
          code: trimmedCode,
          student:kind==="class"?student:undefined,
          pin:kind==="class"?pin:undefined,
          name: trimmedName,
          look:legacyLook,
          restore: !changed && !hero,
        });
        saveSeat(trimmedCode, token, account);
        router.push("/room/" + trimmedCode + "?student=1");
        return;
      }
      const supabase = createBrowserSupabaseClient();
      const { data, error: rpcError } = await supabase.rpc("join_game", {
        p_code: trimmedCode,
        p_nickname: trimmedName,
        p_character_id: legacyLook.characterId,
        p_character_color: legacyLook.color,
        p_character_item: legacyLook.item,
      });
      if (rpcError) {
        setError(rpcError.message || "Could not join the game.");
        return;
      }
      const row = (data ?? {}) as {
        game_id?: string;
        join_code?: string;
        player_id?: string;
        quiz_title?: string;
        character_id?: string;
        character_color?: string;
        character_item?: string;
      };
      if (!row.game_id || !row.player_id) {
        setError("Could not join the game.");
        return;
      }
      try {
        localStorage.setItem(
          `quiz-player:${row.join_code}`,
          JSON.stringify({
            playerId: row.player_id,
            gameId: row.game_id,
            nickname: trimmedName,
            quizTitle: row.quiz_title,
            characterId: row.character_id ?? legacyLook.characterId,
            characterColor: row.character_color ?? legacyLook.color,
            characterItem: row.character_item ?? legacyLook.item,
          }),
        );
      } catch {
        // ignore storage errors
      }
      router.push(`/play/${row.join_code}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      pendingJoin.current=false;setSubmitting(false);
    }
  }

  return (
    <div className="join-panel animate-pop rounded-3xl border border-white/10 bg-stage-800/80 p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
      <p className="font-display text-sm font-semibold tracking-widest text-sun-400 uppercase">
        Player join
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold text-white">
        Join a game
      </h1>
      {initialLink&&account!=="guest"&&<p className="linked-join-context rounded-xl bg-teal-400/10 border border-teal-300/30 p-3 text-sm text-teal-200 mt-3">Selected from My Classes · enter your teacher’s game code.</p>}
      <p className="mt-2 text-white/70">
        Enter the code shown on the host screen, pick a nickname and a
        character.
      </p>

      {canonical.length===7 && !initialLink && !submitting &&
        <ContinuePlaying key={account+canonical} account={account} roomCode={canonical}/>}
      <form
        onSubmit={handleSubmit}
        className="join-fields mt-6 space-y-4"
        noValidate
      >
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-white/80">
            Join code
          </span>
          <input
            type="text"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={7}
            value={code}
            onChange={(e) =>
              changeCode(normalizeGameEntry(e.target.value).slice(0,7))
            }
            onPaste={e=>{const entered=normalizeGameEntry(e.clipboardData.getData("text"));if(SHORT_CODE.test(entered)||LEGACY_ROOM.test(entered)){e.preventDefault();changeCode(entered)}}}
            placeholder="K7F3QX"
            className="w-full rounded-2xl border-2 border-white/10 bg-stage-900/70 px-4 py-3.5 text-center font-display text-2xl font-bold tracking-[0.3em] text-white placeholder-white/35 outline-none transition focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
          />
          <small className="mt-1 block text-white/60">6 letters and numbers · existing numeric codes still work.</small>
        </label>
        {resolving&&<p role="status">Checking game code…</p>}
        {SHORT_CODE.test(code)&&resolved?.input===code&&!resolved.canonical&&<p role="status">Code unavailable. Check the code and try again.</p>}

        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-white/80">
            Nickname
          </span>
          <input
            type="text"
            maxLength={20}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Your name"
            className="w-full rounded-2xl border-2 border-white/10 bg-stage-900/70 px-4 py-3.5 text-base text-white placeholder-white/35 outline-none transition focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
          />
        </label>

        {canonical.length===7&&admission==="guest"&&<p role="status">Guest room · no student ID or class PIN needed.</p>}
        {canonical.length===7&&account!=="guest"&&verification==="checking"&&<p role="status" className="rounded-xl border border-white/10 p-3 text-sm">Checking your linked class…</p>}
        {canonical.length===7&&linked&&!manual&&<section className="linked-join-card rounded-2xl border border-teal-300/50 bg-teal-400/10 p-4 space-y-2" aria-label="Verified linked student">
          <p className="text-teal-200 font-bold text-sm">✓ Verified student</p><p className="font-display text-lg font-bold">{linked.className}</p><p className="text-white/80">{linked.studentName}</p><p className="text-sm text-white/70">Room verified for this class. No Student ID or PIN needed.</p>
          <button type="button" className="text-sm font-bold text-teal-200 underline underline-offset-4 min-h-11" onClick={()=>{setManual(true);setError(null)}}>Use Student ID & PIN instead</button>
        </section>}
        {canonical.length===7&&account!=="guest"&&verification==="unavailable"&&initialLink&&!manual&&<section className="rounded-2xl border border-answer-red/40 bg-answer-red/10 p-4 space-y-2"><p role="status" className="font-bold">This room is not verified for your selected class.</p><p className="text-sm text-white/75">Check the teacher's game code or return to My Classes. You can still use Student ID and PIN.</p><div className="flex flex-wrap gap-3"><Link className="text-teal-200 font-bold underline min-h-11 flex items-center" href="/my-classes">My Classes</Link><button type="button" className="text-teal-200 font-bold underline min-h-11" onClick={()=>setManual(true)}>Use ID & PIN</button></div></section>}
        {canonical.length===7&&linked&&manual&&<button type="button" className="text-teal-200 font-bold underline min-h-11" onClick={()=>{setManual(false);setStudent("");setPin("");setError(null)}}>Use verified linked student instead</button>}
        {canonical.length === 7 && admission!=="guest" && (account==="guest"||manual||(!linked&&verification==="idle"&&!initialLink)) && (
          <div className="space-y-2">
            <label>
              Student ID
              <input
                className="block w-full rounded-xl bg-stage-900 p-3"
                value={student}
                onChange={(e) => setStudent(e.target.value)}
              />
            </label>
            <label>
              Class PIN
              <input
                className="block w-full rounded-xl bg-stage-900 p-3"
                type="password"
                autoComplete="off"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
            </label>
          </div>
        )}
        {personalContext&&personalLoading&&<p role="status" className="rounded-xl bg-white/5 p-3 text-sm">Checking your Hero Vault…</p>}
        {signed&&<section className="join-main-hero rounded-2xl border border-teal-300/40 bg-teal-400/10 p-3" aria-label="Main Hero selection">
          <div className="flex items-center gap-3"><div className="h-12 w-12 sm:h-16 sm:w-16 shrink-0 rounded-xl bg-stage-900/60 p-1"><CharacterPicture characterId={shownHero} color={characterDefaultColor(shownHero)} item="none" rewards={personal&&personalContext?look.rewards:undefined}/></div>
          <div className="min-w-0 flex-1"><p className="font-display text-base font-bold">{knownMain?"Main Hero · "+characterName(knownMain):accountMainLoading?"Checking Main Hero…":"Choose your hero"}</p>
          <p className="text-xs text-white/75">{previewMainBeforeCode?"Eligibility is checked after you enter the game code.":("Selected for this game · "+characterName(selectedHero))}</p></div>
          <button type="button" aria-expanded={customizeOpen} aria-controls={customizeId} disabled={personalLoading} className="min-h-11 shrink-0 rounded-xl border border-teal-300/40 px-2 sm:px-3 py-2 text-xs sm:text-sm font-bold" onClick={()=>setCustomizeOpen(v=>!v)}>{customizeOpen?"Done":"Customize hero"}</button></div>
          {freeFallback&&<p className="mt-2 text-sm text-white/80">This join type uses free heroes only. Your saved Main Hero remains unchanged.</p>}
          {personal&&personalContext&&<p className="mt-2 text-sm text-white/80">{personal.classHero?"This class has a saved hero preference.":"This class follows your Main Hero."} Choose another owned hero for this game only.</p>}
          {customizeOpen&&personal&&personalContext&&<div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={personalLoading||look.characterId===personal.mainHero} className="min-h-11 rounded-xl border border-white/20 px-3 text-sm" onClick={()=>void savePersonalChoice("set_main")}>Set as Main Hero</button>
          <button type="button" disabled={personalLoading||look.characterId===personal.classHero} className="min-h-11 rounded-xl border border-white/20 px-3 text-sm" onClick={()=>void savePersonalChoice("set_class")}>Use for this class</button>
          {personal.classHero&&<button type="button" disabled={personalLoading} className="min-h-11 rounded-xl border border-white/20 px-3 text-sm" onClick={()=>void savePersonalChoice("clear_class")}>Follow Main Hero</button>}</div>}
        </section>}
        {personalMessage&&<p role="status" className="text-sm text-teal-200">{personalMessage}</p>}
        <div id={customizeId} hidden={signed&&!customizeOpen}>{(!signed||customizeOpen)&&<CharacterPicker
          matchIdentityOnly={!!personal&&!!personalContext}
          allowedHeroIds={personal&&personalContext?personal.eligible:signed?freeHeroes.map(c=>c.id):undefined}
          value={look}
          onChange={(v) => {
            mark(true);
            setLook(personal&&personalContext?{characterId:v.characterId,color:characterDefaultColor(v.characterId),item:"none",rewards:Object.values(personal.gear??{}).join(",")}:v);
          }}
        />}</div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-answer-red/40 bg-answer-red/15 px-4 py-3 text-sm text-white"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting||personalLoading||resolving||!canonical||(canonical.length===7&&(admissionCode!==canonical||!admission))||(canonical.length===7&&account!=="guest"&&verification==="checking")||(canonical.length===7&&!!initialLink&&!linked&&!manual&&admission!=="guest")}
          className="w-full rounded-2xl bg-sun-400 px-5 py-3.5 font-display text-lg font-bold text-stage-900 shadow-[0_5px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none disabled:cursor-wait disabled:opacity-70"
        >
          {submitting ? "Joining…" : "Join game"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-white/55">
        <Link
          href="/"
          className="underline decoration-white/30 underline-offset-4 hover:text-white"
        >
          Back to home
        </Link>
      </p>
    </div>
  );
}

