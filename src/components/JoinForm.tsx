"use client";

import { saveSeat, seatToken, saveLinkedSeat } from "@/classroom/recovery";
import { rpc } from "@/classroom/model";
import { linkedRoomRpc,type LinkedRoomPreview,type LinkedRoomJoin } from "@/classroom/linkedRoom";
import { useEffect, useState } from "react";
import { readLocalLook } from "@/lib/localLook";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { CharacterPicker } from "@/components/CharacterPicker";
import {
  freeHeroes,
  isCharacterId,
  characterDefaultColor,
  DEFAULT_LOOK,
  type CharacterLook,
} from "@/lib/characters";

const CODE_RE = /^[0-9]{6,7}$/;

export function JoinForm({
  account, hero,
  initialCode = "", initialLink,
}: {
  account: string; hero?: string;
  initialCode?: string; initialLink?:string;
}) {
  const router = useRouter();
  const [code, setCode] = useState(
    typeof initialCode === "string" && CODE_RE.test(initialCode)
      ? initialCode
      : "",
  );
  const [admission,setAdmission]=useState<"class"|"guest"|null>(null);
  const [linked,setLinked]=useState<LinkedRoomPreview|null>(null);
  const [verification,setVerification]=useState<"idle"|"checking"|"verified"|"unavailable">("idle");
  const [manual,setManual]=useState(false);
  useEffect(()=>{
    let active=true;setAdmission(null);setLinked(null);setVerification("idle");setManual(false);
    if(code.length!==7)return()=>{active=false};
    if(account!=="guest")setVerification("checking");
    void (async()=>{
      const kind=await rpc<"class"|"guest">("room_kind",{code}).catch(()=>"class" as const);
      if(!active)return;
      setAdmission(kind);
      if(kind!=="class"||account==="guest"){setVerification("idle");return;}
      try{
        const value=await linkedRoomRpc<LinkedRoomPreview>("preview",{code,...(initialLink?{linkId:initialLink}:{})});
        if(!active)return;
        if(value.eligible!==true||value.roomCode!==code||!value.linkId)throw Error("Verification unavailable");
        setLinked(value);setVerification("verified");
        setNickname(n=>n||value.studentName.trim().slice(0,20));setStudent("");setPin("");
      }catch{if(active){setLinked(null);setVerification("unavailable");if(!initialLink)setManual(true);}}
    })();
    return()=>{active=false};
  },[code,account,initialLink]);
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedCode = code.trim();
    const trimmedName = nickname.trim();
    if (!CODE_RE.test(trimmedCode)) {
      setError("Enter a valid 6 or 7 digit code.");
      return;
    }
    if (trimmedName.length < 1 || trimmedName.length > 20) {
      setError("Nickname must be 1 to 20 characters.");
      return;
    }
    setSubmitting(true);
    try {
      if (trimmedCode.length === 7) {
        const kind=admission??await rpc<"class"|"guest">("room_kind",{code:trimmedCode}).catch(()=>"class" as const);
        if(kind==="class"&&linked&&!manual){
          const seat=await linkedRoomRpc<LinkedRoomJoin>("join",{code:trimmedCode,linkId:linked.linkId,name:trimmedName,look,restore:!changed&&!hero});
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
          look,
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
        p_character_id: look.characterId,
        p_character_color: look.color,
        p_character_item: look.item,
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
            characterId: row.character_id ?? look.characterId,
            characterColor: row.character_color ?? look.color,
            characterItem: row.character_item ?? look.item,
          }),
        );
      } catch {
        // ignore storage errors
      }
      router.push(`/play/${row.join_code}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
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
      {initialLink&&account!=="guest"&&<p className="linked-join-context rounded-xl bg-teal-400/10 border border-teal-300/30 p-3 text-sm text-teal-200 mt-3">Selected from My Classes · enter your teacher’s 7-digit game code.</p>}
      <p className="mt-2 text-white/70">
        Enter the code shown on the host screen, pick a nickname and a
        character.
      </p>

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
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={7}
            value={code}
            onChange={(e) =>
              setCode(e.target.value.replace(/\D/g, "").slice(0, 7))
            }
            placeholder="123456"
            className="w-full rounded-2xl border-2 border-white/10 bg-stage-900/70 px-4 py-3.5 text-center font-display text-2xl font-bold tracking-[0.3em] text-white placeholder-white/35 outline-none transition focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
          />
        </label>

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

        {code.length===7&&admission==="guest"&&<p role="status">Guest room · no student ID or class PIN needed.</p>}
        {code.length===7&&account!=="guest"&&verification==="checking"&&<p role="status" className="rounded-xl border border-white/10 p-3 text-sm">Checking your linked class…</p>}
        {code.length===7&&linked&&!manual&&<section className="linked-join-card rounded-2xl border border-teal-300/50 bg-teal-400/10 p-4 space-y-2" aria-label="Verified linked student">
          <p className="text-teal-200 font-bold text-sm">✓ Verified student</p><p className="font-display text-lg font-bold">{linked.className}</p><p className="text-white/80">{linked.studentName}</p><p className="text-sm text-white/70">Room verified for this class. No Student ID or PIN needed.</p>
          <button type="button" className="text-sm font-bold text-teal-200 underline underline-offset-4 min-h-11" onClick={()=>{setManual(true);setError(null)}}>Use Student ID & PIN instead</button>
        </section>}
        {code.length===7&&account!=="guest"&&verification==="unavailable"&&initialLink&&!manual&&<section className="rounded-2xl border border-answer-red/40 bg-answer-red/10 p-4 space-y-2"><p role="status" className="font-bold">This room is not verified for your selected class.</p><p className="text-sm text-white/75">Check the teacher's game code or return to My Classes. You can still use Student ID and PIN.</p><div className="flex flex-wrap gap-3"><Link className="text-teal-200 font-bold underline min-h-11 flex items-center" href="/my-classes">My Classes</Link><button type="button" className="text-teal-200 font-bold underline min-h-11" onClick={()=>setManual(true)}>Use ID & PIN</button></div></section>}
        {code.length===7&&linked&&manual&&<button type="button" className="text-teal-200 font-bold underline min-h-11" onClick={()=>{setManual(false);setStudent("");setPin("");setError(null)}}>Use verified linked student instead</button>}
        {code.length === 7 && admission!=="guest" && (account==="guest"||manual||(!linked&&verification==="idle"&&!initialLink)) && (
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
        <CharacterPicker
          value={look}
          onChange={(v) => {
            mark(true);
            setLook(v);
          }}
        />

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
          disabled={submitting||(code.length===7&&account!=="guest"&&verification==="checking")||(code.length===7&&!!initialLink&&!linked&&!manual&&admission!=="guest")}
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

