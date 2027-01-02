"use client";
import { Standings } from "./Standings";
import TVLink from "./TVLink";
import { MatchRaceBoard } from "./MatchRaceBoard";
import { matchRaceFrame,type MatchRaceHistory } from "@/lib/matchRace";
import { useQuizSounds } from "@/lib/sounds";
import { useMatchSounds } from "./useMatchSounds";
import { useFindMatchMusic } from "./useFindMatchMusic";
import {MatchTugBoard} from "./MatchTugBoard";
import type {TvTug} from "@/lib/tvAction";
import { useEffect, useRef, useState } from "react";
import { db, type Question } from "@/classroom/model";
import {heroPlay,type HeroPlayOptions} from "@/lib/heroJourney";
import {PublicQuizRewardCard,usePublicRewardEligibility} from "@/components/PublicQuizRewardCard";
import {publicRewards,publicRewardExplanation,publicRewardProgress,type PublicWallet,type PublicRewardOutcome} from "@/classroom/publicRewards";
import { pulseActivity, releaseActivity, useLiveCounts } from "@/classroom/liveActivity";
import { Response } from "@/classroom/Question";
import {isDataSaverEnabled} from "@/lib/dataSaver";
import {matchPollDelay,matchPendingOutcome,validPending,type MatchPending} from "@/lib/connectionPolicy";
import {masteryHero} from "@/lib/scriptureHeroes";
import { HeroModel, CharacterPicker } from "@/components/CharacterPicker";
import {
  publicHeroCatalog,
  freeHeroes,
  characterDefaultColor,
  characterName,
  type CharacterId,
} from "@/lib/characters";
import {homeGameMode,HOME_GAME_MODES} from "@/lib/homeGameModes";
import {DEFAULT_MATCH_NICKNAME,nicknameOkay,readHomeNickname} from "@/lib/matchNickname";
import {useBingoCompatible} from "@/lib/publicBingoCompatibility";
import {PublicBingoBoard,type PublicBingoState} from "@/components/PublicBingoBoard";
import {BingoWinningReplay} from "@/components/BingoWinningReplay";
import {spotlightLine} from "@/lib/bingoLineDisplay";
import "./match.css";

type Quiz = { code: string; title: string; access: string; count: number };
type Player = {
  name: string;
  hero: CharacterId;
  score: number;
  ready: boolean;
  team?:number;
  hits?:number;
  roundHits?:number;
};
type State = {
  phase:
    | "waiting"
    | "ready"
    | "countdown"
    | "open"
    | "reveal"
    | "finished"
    | "cancelled"
    | "expired"
    | "unavailable";
  players: Player[];
  seat: number;
  title: string;
  mode: string;
  code: string;
  round: number;
  total: number;
  left: number;
  question?: Question;
  submitted: boolean;
  points?: number;
  action?:TvTug;
  publicReward?:PublicRewardOutcome;
  bingo?:PublicBingoState;
  error?: string;
};
const sessionKey = "quest.duel.v1";
const pendingKey="quest.answer.pending.v1";
const done = (phase: string) =>
  ["finished", "cancelled", "expired", "unavailable"].includes(phase);
const heroes = publicHeroCatalog;
function Avatar({ id }: { id: CharacterId }) {
  const hero = heroes.find((c) => c.id === id) ?? heroes[0];
  return (
    <div className="duel-hero">
      <HeroModel
        value={{ characterId: hero.id, color: hero.defaultColor, item: "none" }}
      />
    </div>
  );
}
export default function Match({signedIn=false,account,initialHomeFlow=false}:{signedIn?:boolean;account?:string;initialHomeFlow?:boolean}) {
  const [quizzes, list] = useState<Quiz[]>([]),
    [code, choose] = useState(""),
    [mode, setMode] = useState("classic"),
    [nickname, setName] = useState(DEFAULT_MATCH_NICKNAME),
    [hero, pick] = useState<CharacterId | "random">("random"),
    [gallery, showGallery] = useState(false),
    [preview, setPreview] = useState<CharacterId>("fox");
  const [homeFlow,setHomeFlow]=useState(initialHomeFlow),[quizSearch,setQuizSearch]=useState("");
  const [publicWallet,setPublicWallet]=useState<PublicWallet>();
  const [mainOptions,setMainOptions]=useState<HeroPlayOptions|null>(null),[mainNotice,setMainNotice]=useState(""),[mainBusy,setMainBusy]=useState(false);
  const availableHeroes=heroes.filter(c=>mainOptions?mainOptions.eligible.includes(c.id):freeHeroes.some(x=>x.id===c.id)||publicWallet?.unlocked.includes(c.id));
  const userPicked=useRef(false),previewTouched=useRef(false),accountEpoch=useRef(0);
  useEffect(()=>{let active=true;accountEpoch.current++;userPicked.current=false;previewTouched.current=false;setPublicWallet(undefined);setMainOptions(null);setMainNotice("");setMainBusy(false);setPreview("fox");pick("random");showGallery(false);
   const params=new URLSearchParams(location.search);
   const fromHome=params.get("flow")==="home";
   setHomeFlow(fromHome);
   if(fromHome){
    const savedName=readHomeNickname();
    let activeSeat=false;
    try{activeSeat=!!sessionStorage.getItem(sessionKey);}catch{}
    if(!savedName&&!activeSeat){
     const requestedMode=homeGameMode(params.get("mode"));
     const publicMode=requestedMode&&HOME_GAME_MODES.find(m=>m.id===requestedMode)?.publicMatch?requestedMode:"classic";
     const back=new URLSearchParams({hub:"hero",mode:publicMode,hero:params.get("hero")??"random"});
     location.replace("/?"+back.toString()+"#game-hub");
     return;
    }
    if(savedName)setName(savedName);
    const requested=params.get("hero") as CharacterId|null;
    const allowed=requested&&freeHeroes.some(h=>h.id===requested)?requested:"random";
    userPicked.current=true;previewTouched.current=true;pick(allowed);
    if(allowed!=="random")setPreview(allowed);
   }
   if(!signedIn)return;
   void Promise.allSettled([publicRewards("read"),account?heroPlay(account,"read",{context:"public"}):Promise.reject(new Error("Guest"))]).then(([wallet,options])=>{
    if(!active)return;if(wallet.status==="fulfilled")setPublicWallet(wallet.value);
    if(options.status==="fulfilled"){setMainOptions(options.value);if(!userPicked.current){if(!previewTouched.current)setPreview(options.value.selected);pick(options.value.selected);}}
    else if(wallet.status==="fulfilled"&&wallet.value.equipped&&!userPicked.current){if(!previewTouched.current)setPreview(wallet.value.equipped);pick(wallet.value.equipped);}
   });
   const {data:{subscription}}=db().auth.onAuthStateChange((e,s)=>{if(e==="SIGNED_OUT"||(account&&s?.user&&s.user.id!==account)){active=false;accountEpoch.current++;setPublicWallet(undefined);setMainOptions(null);setMainNotice("");setMainBusy(false);setPreview("fox");pick("random");showGallery(false);}});
   return()=>{active=false;subscription.unsubscribe()}
  },[signedIn,account]);
  async function setMainPublic(){
   if(!account||!mainOptions||mainBusy||!mainOptions.eligible.includes(preview))return;
   const epoch=accountEpoch.current;setMainBusy(true);setMainNotice("");
   try{const v=await heroPlay(account,"set_main",{context:"public",hero:preview});if(epoch!==accountEpoch.current)return;setMainOptions(v);setMainNotice(masteryHero(preview)?"Public Main Hero saved. Your personal/class main stays unchanged. Use for this match to apply it to this game.":"Main Hero saved. Use for this match to apply it to this game.");}
   catch(e){if(epoch===accountEpoch.current)setMainNotice((e as Error).message)}finally{if(epoch===accountEpoch.current)setMainBusy(false)}
  }
  const [game, show] = useState<State>(),
    [error, warn] = useState(""),
    [busy, lock] = useState(false),
    [loaded, load] = useState(false);
  const compatible=useBingoCompatible(quizzes.map(q=>q.code),mode==="bingo"&&!game);
  const eligible=mode==="bingo"?quizzes.filter(q=>compatible.codes.has(q.code)):quizzes;
  const eligibleKey=eligible.map(q=>q.code).join(",");
  useEffect(()=>{
    if(game||!loaded||mode==="bingo"&&compatible.status!=="ready")return;
    if(!eligible.some(q=>q.code===code))choose(eligible[0]?.code??"");
  },[game,loaded,mode,compatible.status,eligibleKey,code]); // stable code key
  const quizReward=usePublicRewardEligibility(!game&&code&&eligible.some(q=>q.code===code)?[code]:[],signedIn,account);
  const [group, setGroup] = useState(true),
    isGroup = useRef(true);
  const {counts:homeCounts}=useLiveCounts(homeFlow&&!game?eligible.map(q=>q.code):[]);
  const waitingMatch=homeFlow&&!!code&&homeCounts[code]?.joinGroup===group&&homeCounts[code]?.joinMode===mode;
  const token = useRef(""),
    timer = useRef<number>(0),
    seq = useRef(0),
    pending = useRef(false),
    failures = useRef(0), lastActivityPulse=useRef(0);
  const [recovering, recover] = useState(false);
  const pendingAnswer=useRef<MatchPending|undefined>(undefined);
  const [answerQueued,setAnswerQueued]=useState(false);
  function savePending(v:MatchPending|undefined){
    pendingAnswer.current=v;setAnswerQueued(!!v);
    try{if(v)sessionStorage.setItem(pendingKey,JSON.stringify(v));else sessionStorage.removeItem(pendingKey);}catch{/* in-memory recovery still works in this tab */}
  }
  const matchAudio=useQuizSounds({toggleCue:false});
  useMatchSounds(game,false,matchAudio.play,recovering,matchAudio.enabled);
  useFindMatchMusic(matchAudio.music,game?.phase??(loaded?"setup":undefined),recovering,false,game?.mode==="bingo");
  const raceHistory=useRef<MatchRaceHistory|undefined>(undefined);
  const [race,setRace]=useState<MatchRaceHistory>();
  async function sync(op: string, params: object = {}) {
    if (pending.current || !token.current) return;
    if(!navigator.onLine){recover(true);warn("Connection lost. Waiting to reconnect…");return;}
    const serial = ++seq.current;
    window.clearTimeout(timer.current);
    if (op !== "state") {
      pending.current = true;
      lock(true);
    }
    let delay = 1050;
    let rejected = false;
    let retryAnswer:MatchPending|undefined;
    try {
      const { data, error, status } = await db()
        .rpc(isGroup.current ? "quest_group" : "quest_match", {
          op,
          args: { token: token.current, ...params },
        })
        .abortSignal(AbortSignal.timeout(8000));
      if (serial !== seq.current) return;
      const state = data as State;
      rejected =
        !!state?.error || (status >= 400 && status < 500 && status !== 408);
      if (error || !state?.phase || state.error)
        throw Error(state?.error || error?.message || "Connection interrupted");
      failures.current = 0;
      recover(false);
      warn("");
      if(state.mode==="racing"&&Array.isArray(state.players)){
        raceHistory.current=matchRaceFrame(raceHistory.current,{...state,round:state.round+1});setRace(raceHistory.current);
      }else{raceHistory.current=undefined;setRace(undefined);}
      show(state);
      // A lost response may mean the answer already committed. Always read the
      // same seat first. Retry only the exact attempted answer for an open,
      // unsubmitted round. Server remains authoritative and idempotent.
      const disposition=matchPendingOutcome(pendingAnswer.current,token.current,state);
      if(disposition==="discard")savePending(undefined);
      else if(disposition==="restore"&&op==="state")retryAnswer=pendingAnswer.current;
      const activityKind=isGroup.current?"group":"duel";
      if(done(state.phase)) void releaseActivity(activityKind,token.current);
      else if(Date.now()-lastActivityPulse.current>4000){lastActivityPulse.current=Date.now();void pulseActivity(activityKind,token.current);}
      if (done(state.phase)) {
        sessionStorage.removeItem(sessionKey);
        savePending(undefined);
        token.current = "";
      } else {
        choose(state.code);
        // Spread shared Wi-Fi traffic, waking promptly at server phase changes.
        delay = Math.min(state.left+50,matchPollDelay(state,isDataSaverEnabled(),document.hidden)+Math.random()*250);
        delay=Math.max(180,delay);
      }
    } catch (e) {
      if (serial !== seq.current) return;
      raceHistory.current=undefined;setRace(undefined);
      const message = e instanceof Error ? e.message : "Connection interrupted";
      if (op === "find" && rejected) {
        sessionStorage.removeItem(sessionKey);
        savePending(undefined);
        token.current = "";
        warn(message + ". Try again.");
      } else {
        if(op==="answer"&&rejected&&!message.includes("Too many requests"))savePending(undefined);
        // The server may have accepted a join or answer before the reply
        // was lost. Recover the same seat by reading state before any exact-answer retry.
        recover(true);
        const throttled = message.includes("Too many requests");
        warn(
          throttled
            ? "Busy network. We’ll reconnect automatically within a minute."
            : "Checking your match connection…",
        );
        delay = throttled
          ? 60000
          : Math.min(8000, 650 * 2 ** Math.min(failures.current++, 4)) +
            Math.random() * 350;
      }
    } finally {
      if (serial === seq.current) {
        pending.current = false;
        lock(false);
        load(true);
        if (token.current)
          timer.current = window.setTimeout(() => {
            const v=pendingAnswer.current;
            if(retryAnswer&&v===retryAnswer&&v.token===token.current)void sync("answer",{round:v.round,answer:v.answer});
            else void sync("state");
          }, retryAnswer?0:delay);
      }
    }
  }
  useEffect(() => {
    let live = true;
    async function init() {
      try {
        const stored = sessionStorage.getItem(sessionKey);
        if (stored) {
          isGroup.current = stored.startsWith("group:");
          setGroup(isGroup.current);
          token.current = stored.replace(/^group:/, "");
          try{const previous=JSON.parse(sessionStorage.getItem(pendingKey)||"null");
            if(validPending(previous)&&previous.token===token.current)savePending(previous);else savePending(undefined);
          }catch{savePending(undefined);}
          void sync("state");
          return;
        }
        const { data, error } = await db().rpc("quest_access", {
          op: "library",
          args: {},
        });
        if (!live) return;
        if (error) throw Error(error.message);
        const allowed = (data as Quiz[]).filter((q) => q.access === "public");
        list(allowed);
        const preferences = new URLSearchParams(location.search);
        const selected = preferences.get("quiz");
        const preferredMode=preferences.get("mode");
        const selectedMode=homeGameMode(preferredMode);
        if(selectedMode&&HOME_GAME_MODES.find(m=>m.id===selectedMode)?.publicMatch)setMode(selectedMode);
        const preferredGroup=preferences.get("group");
        if(preferredGroup==="0"||preferredGroup==="1")setGroup(preferredGroup==="1");
        choose(
          allowed.find((q) => q.code === selected)?.code ||
            allowed[0]?.code ||
            "",
        );
      } catch {
        if (live)
          warn(
            "Could not load matches. Check your connection and enable tab storage.",
          );
      }
      if (live) load(true);
    }
    void init();
    const reconnect = () => {
      if (token.current && !document.hidden) void sync("state");
    };
    const disconnect=()=>{window.clearTimeout(timer.current);if(token.current){recover(true);warn("Connection lost. Waiting to reconnect…");}};
    window.addEventListener("offline",disconnect);
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      live = false;
      seq.current++;
      window.clearTimeout(timer.current);
      window.removeEventListener("offline",disconnect);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, []);
  function find() {
    if (!code || busy || token.current || !eligible.some(q=>q.code===code)) return;
    if (!nicknameOkay(nickname)) {
      warn(
        "Choose a playful nickname of 2–20 letters, numbers, spaces, or dashes. No contact details or offensive names.",
      );
      return;
    }
    try {
      raceHistory.current=undefined;setRace(undefined);
      savePending(undefined);
      token.current = crypto.randomUUID();
      isGroup.current = group;
      sessionStorage.setItem(
        sessionKey,
        (group ? "group:" : "") + token.current,
      );
    } catch {
      token.current = "";
      warn("Enable tab storage to play and reconnect.");
      return;
    }
    matchAudio.enableDefaultMusic();
    void sync("find", {
      code,
      mode,
      nickname: nickname.trim(),
      hero:
        hero === "random"
          ? availableHeroes[Math.floor(Math.random() * availableHeroes.length)].id
          : availableHeroes.some(c=>c.id===hero)?hero:freeHeroes[0].id,
    });
  }
  function submit(answer:string[]){
    if(!game||game.phase!=="open"||game.submitted||game.left<=0||pending.current||pendingAnswer.current||!token.current)return;
    const v={token:token.current,round:game.round,answer:[...answer]};if(!validPending(v))return;
    savePending(v);void sync("answer",{round:v.round,answer:v.answer});
  }
  const [bingoPodiumDone,setBingoPodiumDone]=useState(false);
  useEffect(()=>{if(game?.phase!=="finished")setBingoPodiumDone(false)},[game?.phase]);
  const phase = game?.phase,
    players = game?.players ?? [],
    mine = game && players[game.seat];
  const showRace=!!game&&game.mode==="racing"&&["countdown","open","reveal","finished"].includes(game.phase)&&players.length>0;
  const showTug=!!game&&game.mode==="tug"&&game.action?.kind==="tug"&&game.action.sides?.length===2&&["countdown","open","reveal","finished"].includes(game.phase)&&players.length>0;
  const raceFrame=showRace&&game?(race??matchRaceFrame(undefined,{...game,round:game.round+1})):undefined;
  const seconds = Math.ceil((game?.left || 0) / 1000);
  const formatControls = <div className="match-format-controls">
    <span className="match-format-label">Match size</span>
    <div className="duel-pair">
      <button type="button" aria-pressed={group} onClick={()=>setGroup(true)}>Group · 2–50</button>
      <button type="button" aria-pressed={!group} onClick={()=>setGroup(false)}>1 vs 1</button>
    </div>
    {group&&<small>Wait up to 60 seconds. The game starts when at least two players are ready.</small>}
  </div>;
  return (
    <main className="desk stack duel">
      <section className="sheet stack">
        <div className="duel-head match-player-head">
          <small>LIVE · {group ? "GROUP · 2–50" : "1 V 1"}</small>
          <div className="match-head-actions" role="group" aria-label="Player game controls">
            <button type="button" className="match-effects match-music" aria-pressed={matchAudio.music} aria-label={"Music "+(matchAudio.music?"on":"off")} onClick={matchAudio.toggleMusic}>
              <span className="match-control-label">Music</span>
              <span className="match-control-status">{matchAudio.music?"On":"Off"}</span>
            </button>
            <button type="button" className="match-effects" aria-pressed={matchAudio.enabled} aria-label={"Effects "+(matchAudio.enabled?"on":"off")} onClick={matchAudio.toggle}>
              <span className="match-control-label">Effects</span>
              <span className="match-control-status">{matchAudio.enabled?"On":"Off"}</span>
            </button>
            <a href="/library" aria-label="Quiz library" className="match-library-link">
              <span className="match-control-label">Library</span><span className="match-control-status" aria-hidden="true">→</span>
            </a>
          </div>
        </div>
        {homeFlow&&!game&&<nav className="match-home-steps" aria-label="Back to hero selection">
          <a href={"/?hub=hero&mode="+encodeURIComponent(mode)+"&hero="+encodeURIComponent(hero)+"#game-hub"}>← Back to Choose Hero</a>
        </nav>}
        <h1>{game?.title || (homeFlow?"Choose a Quiz":"Find Match")}</h1>
        {error && (
          <div role="alert">
            {error}{" "}
            <button
              onClick={() =>
                token.current ? void sync("state") : location.reload()
              }
            >
              Retry
            </button>
          </div>
        )}
        {!loaded && <p role="status">Connecting…</p>}
        {loaded &&
          !recovering &&
          !game &&
          (!quizzes.length ? (
            <>
              <p>No approved public quizzes are available yet.</p>
              <a href="/library">Browse the public library →</a>
            </>
          ) : (
            <>
              <p className={homeFlow?"match-home-intro":undefined}>
                {homeFlow?"Search for a public quiz, then choose your match size.":"Join real players on the same quiz and mode. Play as a guest or sign in to earn public rewards. No chat. Scores stay out of class grades."}
              </p>
              <fieldset disabled={busy} className="stack">
                {!homeFlow&&formatControls}
                {homeFlow ? <div className="match-home-quizzes">
                  <label>Search public quizzes
                    <input type="search" value={quizSearch} onChange={e=>setQuizSearch(e.target.value)} placeholder="Search by title"/>
                  </label>
                  <div className="match-home-quiz-grid" role="group" aria-label="Public quizzes">
                   {eligible.filter(q=>q.title.toLowerCase().includes(quizSearch.trim().toLowerCase())).map(q=>
                    <button type="button" key={q.code} aria-pressed={code===q.code} onClick={()=>choose(q.code)}>
                     <span className="match-home-quiz-card-content">
                      <strong>{q.title}</strong>
                      <span className="match-home-quiz-meta">
                       <small>{q.count} {q.count===1?"round":"rounds"}</small>
                       {homeCounts[q.code]?.joinGroup===group&&homeCounts[q.code]?.joinMode===mode&&<small className="match-quiz-waiting">● Waiting match</small>}
                       {code===q.code&&<small className="match-quiz-selected" aria-hidden="true">✓ Selected</small>}
                      </span>
                     </span>
                    </button>)}
                  </div>
                  {eligible.length>0&&!eligible.some(q=>q.title.toLowerCase().includes(quizSearch.trim().toLowerCase()))&&<p role="status">No quizzes match your search.</p>}
                </div> : <label>
                  Public quiz
                  <select value={eligible.some(q=>q.code===code)?code:""} disabled={!eligible.length||mode==="bingo"&&compatible.status!=="ready"} onChange={(e) => choose(e.target.value)}>
                    {eligible.map((q) => (
                      <option key={q.code} value={q.code}>
                        {q.title} · {q.count}{" "}
                        {q.count === 1 ? "round" : "rounds"}
                      </option>
                    ))}
                  </select>
                </label>}
                {homeFlow&&formatControls}
                {eligible.some(q=>q.code===code)&&<PublicQuizRewardCard value={quizReward.data[code]} status={quizReward.status} loginNext={"/match?quiz="+encodeURIComponent(code)+"&mode="+encodeURIComponent(mode)}/>}
                {mode==="bingo"&&<>
                  <p className="match-tug-help">Two free cards · verified line wins. One ungraded repeat cycle if needed. No paid extra card.</p>
                  {compatible.status==="loading"&&<p role="status">Checking Bingo-compatible quizzes…</p>}
                  {compatible.status==="error"&&<p role="alert">Bingo availability is unavailable. Try again later.</p>}
                  {compatible.status==="ready"&&!eligible.length&&<p>No public quizzes have at least five fully graded questions yet.</p>}
                </>}
                {!homeFlow&&<div className="duel-profile">
                  {hero === "random" ? (
                    <div className="match-random" aria-label="Random hero">
                      ✦
                    </div>
                  ) : (
                    <Avatar id={hero} />
                  )}
                  <div className="stack">
                    <label>
                      Nickname
                      <input
                        value={nickname}
                        onChange={(e) => {
                          setName(e.target.value);
                          warn("");
                        }}
                        maxLength={20}
                        autoComplete="off"
                        aria-describedby="match-nickname-help"
                      />
                    </label>
                    <small id="match-nickname-help">
                      Use a playful nickname, not your real name or contact
                      details.
                    </small>
                    <div className="match-current-choice">
                      {hero!=="random"&&mainOptions?.mainEligible&&hero===mainOptions.mainHero&&<span className="match-main-badge">✦ Main Hero</span>}
                      <button type="button" aria-expanded={gallery} aria-controls="match-hero-gallery"
                        onClick={()=>{if(!gallery){previewTouched.current=false;setPreview(hero!=="random"&&availableHeroes.some(h=>h.id===hero)?hero:mainOptions?.selected??availableHeroes[0]?.id??"fox");}showGallery(!gallery)}}>
                        {gallery?"Hide heroes":hero==="random"?"Choose Hero · Random":characterName(hero)+" · Change hero"}
                      </button>
                    </div>
                  </div>
                </div>}
                {!homeFlow&&mainOptions&&<p className="match-tug-help">{mainOptions.mainEligible?`${mainOptions.mainHero&&masteryHero(mainOptions.mainHero)?"Public Main Hero":"Main Hero"} · ${characterName(mainOptions.mainHero!)}. Choose another hero for this match only.`:"Your saved Main Hero is not public-eligible. Choose a free or public-owned hero; private class gear stays private."}</p>}
                {!homeFlow&&<div id="match-hero-gallery" hidden={!gallery}>
                {gallery&&<div className="match-gallery">
                    <div className="match-gallery-heading">
                      <small>Preview only · choose to use this hero</small>
                      <button type="button" aria-pressed={hero==="random"} onClick={()=>{userPicked.current=true;pick("random");showGallery(false)}}>✦ Random hero</button>
                    </div>
                    <CharacterPicker
                      matchIdentityOnly
                      publicVariants
                      allowedHeroIds={availableHeroes.map(c=>c.id)}
                      mainHeroId={mainOptions?.mainEligible?mainOptions.mainHero??undefined:undefined}
                      value={{characterId:preview,color:characterDefaultColor(preview),item:"none"}}
                      onChange={(v)=>{previewTouched.current=true;setPreview(v.characterId)}}
                    />
                    <div className="match-gallery-choice">
                      {mainOptions?.mainEligible&&preview===mainOptions.mainHero&&<span className="match-main-badge">✦ Current Main Hero</span>}
                      <button type="button" className="match-use-choice" disabled={!availableHeroes.some(h=>h.id===preview)} onClick={()=>{if(!availableHeroes.some(h=>h.id===preview))return;userPicked.current=true;pick(preview);showGallery(false)}}>Use {characterName(preview)} for this match</button>
                      {mainOptions&&account&&preview!==mainOptions.mainHero&&mainOptions.eligible.includes(preview)&&<button type="button" className="match-save-main" disabled={mainBusy} onClick={()=>void setMainPublic()}>{mainBusy?"Saving…":masteryHero(preview)?"Set Public Main Hero":"Set as Main Hero"}</button>}
                    </div>
                    {mainNotice&&<p role="status">{mainNotice}</p>}
                    <small>{signedIn?"Use for this match is temporary. Scripture Mastery variants can be saved as your Public Main Hero; ordinary heroes retain the personal Main Hero behavior. Private class heroes and gear stay separate.":"Guests can choose any of the 40 free heroes. Sign in to unlock premium public heroes."}</small>
                  </div>}
                </div>}
                <button
                  className="primary"
                  onClick={find}
                  disabled={!nicknameOkay(nickname)||!eligible.some(q=>q.code===code)}
                >
                  {waitingMatch?(group?"Join waiting group":"Join waiting opponent"):(group?"Find group":"Find opponent")}
                </button>
              </fieldset>
            </>
          ))}
        {game && (
          <>
            {!showRace && !showTug && !group && phase !== "finished" && players.length > 0 && (
              <div className="duel-pair">
                {players.map((p, i) => (
                  <div key={i} className="duel-seat">
                    <Avatar id={p.hero} />
                    <b>
                      {p.name}
                      {i === game.seat ? " · You" : ""}
                    </b>
                    <strong>
                      {phase === "ready"
                        ? p.ready
                          ? "Ready"
                          : "Waiting"
                        : p.score.toLocaleString() + " pts"}
                    </strong>

                  </div>
                ))}
                {phase === "waiting" && (
                  <div className="duel-seat">
                    <h2>…</h2>Looking for a player
                  </div>
                )}
              </div>
            )}
            <div role="status">
              {phase === "waiting" && (
                <p>Searching · {seconds}s left. Keep this tab open.</p>
              )}
              {phase === "ready" && (
                <p>
                  {group
                    ? players.length +
                      " / 50 joined · " +
                      players.filter((p) => p.ready).length +
                      " ready · " +
                      seconds +
                      "s left"
                    : "Opponent found · " + seconds + "s to confirm."}
                </p>
              )}
              {phase === "countdown" && <h2>Starting in {seconds}</h2>}
              {phase === "open" && (
                <div className="duel-head">
                  <b>
                    Round {game.round + 1} / {game.total}
                  </b>
                  <strong>{seconds}s</strong>
                </div>
              )}
              {phase === "reveal" && (
                <h2>
                  +{game.points} points ·{" "}
                  {game.round + 1 === game.total ? "Results" : "Next round"} in{" "}
                  {seconds}s
                </h2>
              )}
              {phase === "cancelled" && (
                <p>
                  {group
                    ? "You left or the lobby closed without enough ready players."
                    : "The search ended or a player left."}
                </p>
              )}
              {phase === "expired" && (
                <p>This session expired. Start a new search.</p>
              )}
              {phase === "unavailable" && (
                <p>This quiz is no longer available.</p>
              )}
            </div>
            {phase === "ready" && (
              <button
                className="primary"
                disabled={busy || mine?.ready}
                onClick={() => {matchAudio.enableDefaultMusic();void sync("ready")}}
              >
                {mine?.ready
                  ? group
                    ? "Ready · Waiting for start"
                    : "Waiting for opponent"
                  : "I’m ready"}
              </button>
            )}
            {phase === "open" &&
              game.question &&
              (game.submitted ? (
                <p>Answer locked · Waiting for results</p>
              ) : answerQueued ? (
                <p role="status">Waiting for answer confirmation… Keep this tab open.</p>
              ) : (
                <Response
                  key={game.round}
                  q={game.question}
                  locked={busy || !!error}
                  left={game.left}
                  play={matchAudio.play}
                  send={submit}
                />
              ))}
            {game.mode==="bingo"&&game.bingo&&["open","reveal","finished"].includes(game.phase)&&
              <PublicBingoBoard state={game.bingo} phase={game.phase} players={players}/>}
            {showRace&&raceFrame&&<MatchRaceBoard frame={raceFrame.frame} action={raceFrame.action} me={mine?.name} sharedAudio={matchAudio}/>}
            {showTug&&game.action&&<MatchTugBoard feed={{title:game.title,mode:"Tug of War",phase:game.phase,round:game.round+1,total:game.total,left:game.left,players,action:game.action}} action={game.action} me={mine?.name} team={mine?.team} recovering={recovering} audio={matchAudio}/>}

            {phase==="finished"&&game.publicReward&&<section className="match-public-reward" aria-label="Public match rewards"><strong>{game.publicReward.status==="earned"?"+20 Public XP · +5 Public Coins":"Public Rewards"}</strong><p>{publicRewardExplanation[game.publicReward.status]}</p>{publicRewardProgress(game.publicReward)&&<p>{publicRewardProgress(game.publicReward)}</p>}<a href={game.publicReward.status==="guest"||game.publicReward.status==="sign_in"?"/login?next=/public-rewards":"/public-rewards"}>Open public rewards →</a></section>}
            {done(game.phase) ? (
              <a href={"/match?quiz="+encodeURIComponent(code)+"&mode="+encodeURIComponent(mode)}>Find another match →</a>
            ) : (
              <div className="line">
                <button disabled={busy} onClick={() => sync("leave")}>
                  {phase === "waiting" || phase === "ready"
                    ? "Cancel"
                    : "Leave match"}
                </button>
              </div>
            )}
            {!done(game.phase) && (
              <TVLink token={token.current} group={group} />
            )}
            {!showRace && !showTug && players.length > 0 && (group || phase === "finished") && (
              <Standings
                players={players}
                sharedAudio={matchAudio}
                onPodiumComplete={()=>setBingoPodiumDone(true)}
                me={mine?.name}
                phase={game.phase}
                last={game.round + 1 === game.total}
              />
            )}
            {game.mode==="bingo"&&phase==="finished"&&bingoPodiumDone&&game.bingo?.won&&mine&&(()=>{
              const state=game.bingo!;
              const card=state.cards.find(c=>spotlightLine({card:c,marked:state.drawn})?.percent===100);
              return card?<BingoWinningReplay sound={matchAudio.enabled} local={[{
                label:mine.name,hero:mine.hero,card,marked:state.drawn.filter(n=>card.includes(n)),coins:0
              }]}/>:null;
            })()}
          </>
        )}
      </section>
    </main>
  );
}
