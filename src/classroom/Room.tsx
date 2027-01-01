"use client";
import {DemoTV,RoomShare} from "@/components/tv/Share";
import {useRoomShortCode} from "@/lib/shortCodes";
import {ClassReview} from "./ClassReview";
import { memo, useEffect, useRef, useState } from "react";
import {WordGrid} from "./WordSearch";
import {ChallengePanel} from "./ChallengePanel";
import {active,challenges} from "@/lib/challenges";
import {LobbyShow,Signal,Intro,RoundShow,Awards,modes} from "./Show";
import { ArenaStage } from "./ArenaStage";
import {BingoStage} from "./BingoStage";
import {BingoWinningReplay,BingoShareWinningCards,type WinningCard} from "@/components/BingoWinningReplay";
import {spotlightLine} from "@/lib/bingoLineDisplay";
import "@/components/bingo-winners-panel.css";
import {BingoLeaderboardFrame,type BingoBoardOptions} from "@/components/BingoSpotlight";
import { Battle, TeamLabel } from "./Battle";
import { Circuit, PowerBar } from "./Circuit";
import { clearStaleDraft, canRetryAnswer, rememberRoom, seatToken, linkedSeat, seatDenied, forgetSeat } from "./recovery";
import {bingoMode,playerTicket,followHost,openPlayer,publishPlayer} from "./bingoTabs";
import { Rehearsal } from "./demo";
import { linkedRoomRpc } from "./linkedRoom";
import { LobbySnapshot } from "./lobbySnapshot";
import { SoundToggle } from "@/components/SoundToggle";
import {DemoPlayStyles} from "./DemoPlayStyles";
import {StudentDemoToolbar} from "./StudentDemoToolbar";
import {StudentDemoHero} from "./StudentDemoHero";
import {characterName, type CharacterLook} from "@/lib/characters";
import { useQuizSounds } from "@/lib/sounds";
import { RaceHero } from "@/components/RaceHero";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { Studio, Progress } from "./Studio";
import { HeroModel } from "@/components/CharacterPicker";
import {
  describe,
  rpc,
  graded,
  type Power,
  type State,
  type Row,
} from "./model";
import { Response, Picture } from "./Question";
import QuestionGuide from "./QuestionGuide";
import { rankGains } from "@/lib/rankMovement";
import "./rank-movement.css";
import {PodiumReveal,prewarmPodium} from "./PodiumReveal";
import {LeaderboardCeremony} from "./LeaderboardCeremony";
import {ceremonyKey,nextCeremonyGate,holdAdvance,type CeremonyGate} from "@/lib/leaderboardCeremony";
import {nextRoundReview,reviewWait,type RoundReviewGate} from "@/lib/roundReview";
import "./round-review.css";
import "./bingo-results-layout.css";
import {nextRacePresentation,finishRacePresentation,replayRacePresentation,settleRacePresentation,shouldAutoReturnRace,type RacePresentation} from "@/lib/racePresentation";
import {RankRows} from "./RankRows";
import {TugSceneFocus} from "./TugSceneFocus";
import {HostAutoNextNav} from "./HostAutoNextNav";
import {HostRoomToolbar} from "./HostRoomToolbar";
import {DataSaverToggle} from "@/components/DataSaverToggle";
import {ConnectionPanel} from "./ConnectionPanel";
import {isDataSaverEnabled} from "@/lib/dataSaver";
import {classroomPollDelay} from "@/lib/connectionPolicy";

// Lobby updates may change one seat while hundreds retain identical hero props.
const LobbyAvatar=memo(CharacterAvatar);
const LobbyHero=memo(function LobbyHero(look:CharacterLook){return <HeroModel value={look}/>;});

function rank(board: Row[], key: "score" | "previous") {
  return [...board].sort((a, b) => b[key] - a[key]);
}
export function Standings({ s, autoOverview=true, settled=false,bingo }: { s: State; autoOverview?:boolean;settled?:boolean;bingo?:BingoBoardOptions }) {
  const [limit, setLimit] = useState(5);
  const [overview, setOverview] = useState(false);
  const [highlight, setHighlight] = useState(s.phase!=="finished"&&!settled);
  const manual = useRef(false);
  const autoPlayed = useRef(false);
  const list = rank(s.board, "score");
  const old = rank(s.board, "previous");
  const previous = new Map(old.map((p, i) => [p.id, i]));
  const gains = rankGains(list, old, (p) => p.previous);
  const mover = list.reduce<Row | undefined>((best, p) => (gains.get(p.id) || 0) > (best ? gains.get(best.id) || 0 : 0) ? p : best, undefined);
  const significant = !!mover && (gains.get(mover.id) || 0) >= 3;
  const winner = s.phase === "finished";
  useEffect(() => {
    const hide = setTimeout(() => setHighlight(false), 3200);
    return () => clearTimeout(hide);
  }, []);
  useEffect(() => {
    if (!autoOverview || !s.host || winner || !significant || list.length <= 5 || manual.current || autoPlayed.current) { setOverview(false); return; }
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches || !matchMedia("(min-width: 760px)").matches) return;
    const show = setTimeout(() => { if (!manual.current && !media.matches) { autoPlayed.current = true; setOverview(true); } }, 1100);
    const restore = setTimeout(() => setOverview(false), 4600);
    return () => { clearTimeout(show); clearTimeout(restore); };
  }, [autoOverview,s.host,winner,significant,list.length]);
  const displayed = overview ? 9999 : limit;
  const compact = displayed === 9999 && list.length > 5;
  const ranking=<RankRows rows={list.slice(0,displayed)} previous={previous} gains={gains} winner={winner} compact={compact} highlight={highlight} settled={settled} mine={s.mine}/>;
  return (
    <section className="sheet stack rank-standings" aria-label={winner ? "Final standings" : "Leaderboard"}>
      <div className="line rank-heading">
        <h2>{winner ? "Final standings" : "Leaderboard"}</h2>
        {[5, 10, 9999].map((n) => (
          <button key={n} aria-pressed={displayed === n} onClick={() => { manual.current = true; setOverview(false); setLimit(n); }}>
            {n === 9999 ? "Everyone" : "Top " + n}
          </button>
        ))}
      </div>
      {mover && (
        <div className="rank-signal" role="status">
          <strong aria-hidden="true">↑</strong><div><small>Top climber</small><b>{mover.name} climbed {gains.get(mover.id)} {gains.get(mover.id) === 1 ? "place" : "places"}!</b></div>
        </div>
      )}
      {overview && <small className="rank-overview-label" role="status">Whole leaderboard overview · returns shortly</small>}
      {bingo?<BingoLeaderboardFrame options={bingo}>{ranking}</BingoLeaderboardFrame>:ranking}
    </section>
  );
}
export default function Room({
  account="guest",
  code,
  student,
  demo = false,
}: {
  code: string;
  student: boolean;
  account?:string; demo?: boolean;
}) {
  const simulation = useRef<Rehearsal | null>(null);
  const chosenHero = useRef<CharacterLook | undefined>(undefined);
  const [studentHeroPicked, setStudentHeroPicked] = useState(false);
  const follower=useRef<ReturnType<typeof followHost>|null>(null);
  const [following,follow]=useState(false);
  const studentDemo = demo && student;
  const [studentAutoWait, setStudentAutoWait] = useState<number|null>(null);
  const [studentCanContinue, setStudentCanContinue] = useState(false);
  const studentSeen = useRef<number|null>(null);
  const studentFeedback = useRef<HTMLDivElement>(null);
  const [wide, project] = useState(false);
  const [projectorFallback,setProjectorFallback]=useState(false);
  const [fullscreenNote,setFullscreenNote]=useState("");
  const fullscreenPending=useRef(false);
  const [queued, queue] = useState(false);
  useEffect(() => {
    const sync = () => {
      const active=!!document.fullscreenElement;
      project(active);
      if(active){setProjectorFallback(false);setFullscreenNote("")}
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  function requestHostFullscreen(){
    if(document.fullscreenElement||fullscreenPending.current)return;
    const fallback=()=>{
      setProjectorFallback(true);
      setFullscreenNote("Browser fullscreen unavailable. Game continues in projector layout.");
    };
    if(!document.fullscreenEnabled||typeof document.documentElement.requestFullscreen!=="function"){
      fallback();return;
    }
    fullscreenPending.current=true;
    try{
      // Invoke synchronously inside the host's Start/Fullscreen click; waiting
      // for network acknowledgement would lose the browser's user activation.
      Promise.resolve(document.documentElement.requestFullscreen()).then(()=>{
        if(document.fullscreenElement){project(true);setProjectorFallback(false);setFullscreenNote("")}
        else fallback();
      },fallback).finally(()=>{fullscreenPending.current=false});
    }catch{fullscreenPending.current=false;fallback()}
  }
  function fullscreen(){
    if(document.fullscreenElement){
      try{Promise.resolve(document.exitFullscreen()).catch(()=>setFullscreenNote("Could not exit browser fullscreen. Press Escape or use your browser controls."))}
      catch{setFullscreenNote("Could not exit browser fullscreen. Press Escape or use your browser controls.")}
    }else if(projectorFallback){setProjectorFallback(false);setFullscreenNote("")}
    else requestHostFullscreen();
  }
  const [left, remaining] = useState(0);
  const [s, set] = useState<State>(),
    [error, warn] = useState(""),
    [pending, busy] = useState(false),
    [online, connected] = useState(true);
  const manualInFlight = useRef(false);
  const autoTickInFlight = useRef(false);
  const [cinematic,setCinematic]=useState(true);
  const cinematicRef=useRef(true);
  const gate=useRef<CeremonyGate|null>(null);
  const racePresentationGate=useRef<RacePresentation|null>(null);
  const [racePresentationTick,racePresentationUpdate]=useState(0);
  const raceReviewShown=useRef<string|null>(null);
  const review=useRef<RoundReviewGate|null>(null);
  const [ceremony,setCeremony]=useState<{key:string;board:Row[];round:number;recap?:boolean}|null>(null);
  useEffect(()=>{try{const enabled=localStorage.getItem("quiz-round-focus")!=="off";cinematicRef.current=enabled;setCinematic(enabled);}catch{}},[]);
  function stateCeremonyKey(next:State){return ceremonyKey(next.idx,next.phase,next.host&&!student&&!next.racing&&!next.q?.skipped,next.board.length);}
  function racePresentationKey(next:State){return next.racing&&next.host&&!student&&next.phase==="reveal"&&!next.q?.skipped?String(next.idx):null;}
  function racePresentationPending(next:State){const key=racePresentationKey(next),active=racePresentationGate.current;return key!==null&&active?.key===key&&!active.complete;}
  function completeRacePresentation(key:string,cycle:number){
    const prior=racePresentationGate.current,next=finishRacePresentation(prior,key,cycle);
    if(next===prior)return;
    racePresentationGate.current=next;
    // Review time starts only when its banner has committed; a delayed render
    // must not consume the separate Auto Next reading interval.
    racePresentationUpdate(n=>n+1);
  }
  function settleRace(key:string,cycle:number){
    const previous=racePresentationGate.current,next=settleRacePresentation(previous,key,cycle);
    if(next===previous)return;
    racePresentationGate.current=next;racePresentationUpdate(n=>n+1);
  }
  useEffect(()=>{
    const active=racePresentationGate.current;
    if(s&&active?.key===racePresentationKey(s)&&shouldAutoReturnRace(active,!!s.autoNext,!!s.paused))completeRacePresentation(active.key,active.cycle);
  },[s?.idx,s?.phase,s?.autoNext,s?.paused,racePresentationTick]);
  function replayRace(){
    if(!s||!racePresentationKey(s)||pending||manualInFlight.current||autoTickInFlight.current)return;
    const previous=racePresentationGate.current,next=replayRacePresentation(previous);
    if(previous===next||!next)return;
    racePresentationGate.current=next;raceReviewShown.current=null;
    review.current=nextRoundReview(null,stateReviewKey(s),false,performance.now());
    racePresentationUpdate(n=>n+1);
  }
  useEffect(()=>{
    if(!s||!racePresentationKey(s)){raceReviewShown.current=null;return;}
    const key=racePresentationKey(s);
    if(racePresentationPending(s)||raceReviewShown.current===key)return;
    raceReviewShown.current=key;
    const banner=document.querySelector(".round-review-banner");
    if(banner){banner.scrollIntoView({block:"start",behavior:"instant"});review.current=nextRoundReview(review.current,stateReviewKey(s),true,performance.now());racePresentationUpdate(n=>n+1);}
  },[s?.idx,s?.phase,s?.racing,s?.host,racePresentationTick]);
  function stateReviewKey(next:State){return next.host&&!student&&next.phase==="reveal"?"review:"+next.idx:null;}
  function acceptState(next:State){
    const raceKey=racePresentationKey(next);
    racePresentationGate.current=nextRacePresentation(racePresentationGate.current,raceKey);
    const k=stateCeremonyKey(next),prior=gate.current;
    gate.current=nextCeremonyGate(prior,k,cinematicRef.current&&next.presentation!=="quick");
    review.current=nextRoundReview(review.current,stateReviewKey(next),!racePresentationPending(next)&&!holdAdvance(gate.current,k)&&(!raceKey||raceReviewShown.current===raceKey),performance.now());
    if(k&&prior?.key!==k&&!gate.current?.complete)setCeremony({key:k,board:next.board.slice(),round:next.idx+1,recap:!!next.presentation});
    else if(!k&&prior)setCeremony(null);
    set(next);
  }
  function completeCeremony(k:string){
    if(gate.current?.key!==k||gate.current.complete)return;
    gate.current={key:k,complete:true};
    if(s&&stateCeremonyKey(s)===k)review.current=nextRoundReview(review.current,stateReviewKey(s),true,performance.now());
    setCeremony(null);
    // Return to the confirmed question and leaderboard; never advance from the cinematic dialog.
    refresh.current();
  }
  function replayCeremony(){
    if(!s||!s.host||student||s.phase!=="reveal"||manualInFlight.current||autoTickInFlight.current||pending||ceremony)return;
    const k=stateCeremonyKey(s);if(!k)return;
    // A deliberate replay of this reveal is a fresh presentation, not a game transition.
    gate.current={key:k,complete:false};
    review.current=nextRoundReview(null,stateReviewKey(s),false,performance.now());
    setCeremony({key:k,board:s.board.slice(),round:s.idx+1});
  }
  function toggleCinematic(){
    const enabled=!cinematicRef.current;cinematicRef.current=enabled;setCinematic(enabled);
    try{localStorage.setItem("quiz-round-focus",enabled?"on":"off");}catch{}
    if(!enabled&&gate.current&&!gate.current.complete)completeCeremony(gate.current.key);
  }
  const [podiumDone,setPodiumDone]=useState(false);
  const audio = useQuizSounds();
  const { play, stopEffects, preparePodium } = audio;
  const warmedPodium=useRef("");
  useEffect(()=>{
    if(!s||(!s.host&&!studentDemo)||s.phase!=="reveal"||s.idx!==s.total-1)return;
    preparePodium();
    const top=rank(s.board,"score").slice(0,3);const signature=top.map(p=>p.look.characterId).join("|");
    if(!isDataSaverEnabled()&&signature!==warmedPodium.current){warmedPodium.current=signature;prewarmPodium(top);}
  },[s,preparePodium,studentDemo]);
  useEffect(()=>{if(s?.phase!=="finished")setPodiumDone(false);},[s?.phase]);
  const heard = useRef("");
  useEffect(() => {
    if (!s) return;
    if (s.countdown) return;
    const cue = s.idx + "-" + s.phase;
    if (heard.current === cue) return;
    const initial = !heard.current;
    heard.current = cue;
    if (initial) return;
    if (s.phase === "finished" && !s.host) void play("finish");
    if (s.phase === "open") void play(s.roundBonus==="final"?"finish":"start");
    if (s.phase === "reveal" && !s.q.skipped) {
      if (s.arena && s.board.some((p) => p.last?.correct)) {
        void play(s.arena);
        return;
      }
      const before = rank(s.board, "previous"),
        now = rank(s.board, "score");
      const rose = now.some(
        (p, i) => (s.host || p.id === s.mine) && p.score > p.previous && i < before.indexOf(p),
      );
      const mine = now.find((p) => p.id === s.mine);
      // The cinematic leaderboard owns the climb cue when it actually moves.
      const movingLater = s.host && ceremony?.key === stateCeremonyKey(s);
      if (rose && !movingLater) void play("rise");
      else if (mine?.last) void play(mine.last.correct ? "correct" : "wrong");
      else void play("reveal");
    }
  }, [s, play, ceremony]);
  useEffect(() => {
    if (s?.phase !== "open") return;
    if (s.paused || s.countdown) {
      remaining(s.left);
      return;
    }
    const end = performance.now() + s.left;
    const update = () => remaining(Math.max(0, end - performance.now()));
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [s]);
  const lockedRound=useRef("");
  useEffect(()=>{
    const id=s?.mine+"-"+s?.idx;
    if(student&&s?.phase==="open"&&s.board.some(p=>p.id===s.mine&&p.answered)&&lockedRound.current!==id){
      lockedRound.current=id;
      void play("place");
    }
  },[s,student,play]);
  const tick = useRef("");
  useEffect(() => {
    if (
      s?.phase !== "open" ||
      s.paused ||
      s.countdown ||
      left <= 0 ||
      left > 5000
    )
      return;
    const k = s.idx + "-" + Math.ceil(left / 1000);
    if (tick.current !== k) {
      tick.current = k;
      void play("tick");
    }
  }, [s, left, play]);
  useEffect(()=>{
    if(!studentDemo||s?.phase!=="reveal") {studentSeen.current=null;return;}
    const node=studentFeedback.current;if(!node)return;
    node.scrollIntoView({block:"center",behavior:"instant"});
    const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting&&entry.intersectionRatio>=0.25)){studentSeen.current=s.idx;refresh.current();}},{threshold:0.25});
    observer.observe(node);return()=>observer.disconnect();
  },[studentDemo,s?.phase,s?.idx]);
  const studentQuestionVisible=studentDemo&&s?.phase==="open"&&!s.countdown;
  useEffect(()=>{if(studentQuestionVisible)document.querySelector(".student-demo .question-response")?.scrollIntoView({block:"start",behavior:"instant"});},[studentQuestionVisible,s?.idx]);
  const [editing, edit] = useState(false);
  const refresh = useRef(() => {}),
    key = "pending:" + code;
  const pendingMemory=useRef<{key:string;account:string;raw:string}|null>(null);
  function readPending(){
    try{const raw=sessionStorage.getItem(key);if(raw)return raw;}catch{}
    const memory=pendingMemory.current;return memory?.key===key&&memory.account===account?memory.raw:null;
  }
  function savePending(raw:string|null){
    pendingMemory.current=raw?{key,account,raw}:null;
    try{if(raw)sessionStorage.setItem(key,raw);else sessionStorage.removeItem(key);}catch{}
  }
  function args() {
    const link=student?linkedSeat(code,account):null;
    return {code,token:student&&!link?seatToken(code,account):null,linkId:link?.linkId};
  }
  async function roomRpc<T>(op:string,params:Record<string,unknown>,signal?:AbortSignal):Promise<T>{
    const link=student?linkedSeat(code,account):null;
    if(!link)return rpc<T>(op,params,signal);
    const current={code,linkId:link.linkId};
    if(op==="state")return linkedRoomRpc<T>(op,{...current,...(params.lobbySnapshot?{lobbySnapshot:params.lobbySnapshot}:{})},signal);
    if(op==="answer")return linkedRoomRpc<T>(op,{...current,idx:params.idx,answer:params.answer},signal);
    if(op==="power")return linkedRoomRpc<T>(op,{...current,idx:params.idx,power:params.power},signal);
    if(op==="signal")return linkedRoomRpc<T>(op,{...current,count:params.count},signal);
    if(op==="equip"&&!params.purchase)return linkedRoomRpc<T>(op,{...current,look:params.look},signal);
    throw Error("This action is unavailable for linked classroom play.");
  }
  useEffect(() => {
    if (demo) {
      const bingo=bingoMode();
      if (bingo&&studentDemo&&location.hash){
        follow(true);
        const ticket=playerTicket();
        if(!ticket){warn("Invalid demo link. Open Player tab from the host.");return}
        const client=followHost(ticket,state=>{connected(true);warn("");acceptState(state)},()=>{connected(false);warn("Waiting for the Bingo host tab…")});
        follower.current=client;
        return ()=>{client.close();follower.current=null};
      }
      const engine = bingo ? Rehearsal.restore(studentDemo) : studentDemo ? Rehearsal.student() : Rehearsal.restore();
      if(bingo){engine.save();if(studentDemo){chosenHero.current=engine.read().board[0].look;}}
      simulation.current = engine;
      const update = () => {
        const current = simulation.current;
        if (!current) return;
        if (studentDemo) {
          if(current.tickStudent(Date.now(), !document.hidden, studentSeen.current===current.read().idx)&&bingo)current.save();
          setStudentAutoWait(current.studentHold());
          setStudentCanContinue(current.studentCanContinue());
        }
        const state = current.read();
        // Keep the reading hold fresh when the tab is hidden. The demo never
        // advances in a background tab, opens a real room or makes an RPC.
        if (document.hidden && state.phase === "reveal") review.current = null;
        acceptState(state);
        if (!document.hidden && !student && state.autoNext && state.autoReady && !state.paused && !manualInFlight.current && !autoTickInFlight.current && !racePresentationPending(state) && !holdAdvance(gate.current,stateCeremonyKey(state)) && reviewWait(review.current,stateReviewKey(state),state.autoDelay,performance.now())===0) {
          autoTickInFlight.current = true;
          try {
            if (current.advanceIfReady(state.phase, state.idx)) {
              current.save();
              acceptState(current.read());
            }
          } finally { autoTickInFlight.current = false; }
        }
      };
      refresh.current = update;
      update();
      const stopSharing=bingo&&!studentDemo?publishPlayer(()=>simulation.current,update):undefined;
      const timer = setInterval(update, 150);
      const onVisibility = () => {
        // Browser timers can be throttled while hidden; restart the reading
        // interval on visibility change even when no hidden poll occurred.
        if (simulation.current?.read().phase === "reveal") review.current = null;
        if (studentDemo) {
          const current = simulation.current;
          current?.resetStudentHold();
          if (document.hidden && current?.read().phase === "open" && !current.read().paused && current.read().left > 0) {current.play("pause");if(bingo)current.save();}
        }
        update();
      };
      document.addEventListener("visibilitychange", onVisibility);
      return () => { stopSharing?.();clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
    }
    let stop = false,
      timer: ReturnType<typeof setTimeout>,
      running = false,
      requested = false;
    let failures=0;
    const lobbySnapshot=new LobbySnapshot();
    let cachedSeat="";
    let hasState=false;
    // Cancel stale reads on disconnect. Writes reconcile against the next state.
    let activeRead:AbortController|undefined;
    const offline=()=>{
      clearTimeout(timer);
      activeRead?.abort();
      lobbySnapshot.clear();
      connected(false);
    };
    async function poll() {
      if (stop) return;
      if(!navigator.onLine){connected(false);clearTimeout(timer);return;}
      if (running) {
        requested = true;
        return;
      }
      requested = false;
      running = true;
      clearTimeout(timer);
      let delay = 1300;
      try {
        if (student && !args().token && !args().linkId)
          throw Error("Please rejoin with your PIN.");
        const seat = args();
        const seatScope=JSON.stringify(seat);
        if(seatScope!==cachedSeat){cachedSeat=seatScope;lobbySnapshot.clear();}
        const read = new AbortController();
        activeRead = read;
        const timeout = setTimeout(() => read.abort(), hasState?8000:15000);
        let wire: State;
        try {
          const known=student?lobbySnapshot.known():undefined;
          wire = await roomRpc<State>("state", {...seat,...(known?{lobbySnapshot:known}:{})}, read.signal);
          read.signal.throwIfAborted();
        } finally {
          clearTimeout(timeout);
          activeRead = undefined;
        }
        if (stop || !navigator.onLine) return;
        if (student && (seat.token !== args().token || seat.linkId!==args().linkId)) {lobbySnapshot.clear();return;}
        const {state,unchanged}=lobbySnapshot.accept(wire);
        delay=classroomPollDelay({...state,submitted:state.board.some(p=>p.id===state.mine&&p.answered)},student,isDataSaverEnabled(),document.hidden);
        if (student) {
          if (!state.mine || !state.board.some(p=>p.id===state.mine)) throw Error("Rejoin using your PIN");
          if(!unchanged){rememberRoom(code,account,state);
          clearStaleDraft(code, state);}
        }
        failures=0;hasState=true;
        if(!unchanged) acceptState(state);
        connected(true);
        warn("");
        // Only live authenticated hosts drive auto-next. The server repeats all
        // eligibility, time and stale-phase checks under the room row lock.
        if (!student && state.host && state.autoNext && state.autoReady && !manualInFlight.current && !autoTickInFlight.current && !racePresentationPending(state) && !holdAdvance(gate.current,stateCeremonyKey(state)) && reviewWait(review.current,stateReviewKey(state),state.autoDelay,performance.now())===0) {
          autoTickInFlight.current=true;
          try{const advanced = await rpc<boolean>("auto_tick", { ...args(), phase: state.phase, idx: state.idx });
          if (advanced) requested = true;}finally{autoTickInFlight.current=false;}
        }
        const saved = student ? readPending() : null;
        if (student && saved && !state.paused && !state.countdown && !manualInFlight.current) {
          let data;
          try { data=JSON.parse(saved); } catch { data=null; }
          if (!data || !canRetryAnswer(state,data))
            savePending(null);
          else {
            if(stop)return;
            await roomRpc("answer", {
              ...args(),
              idx: data.idx,
              answer: data.answer,
            }, AbortSignal.timeout(8000));
            if(stop)return;
            if(readPending()===saved) savePending(null);
            requested=true;
            warn("");
          }
        }
        if(student) queue(!!readPending());
      } catch (e) {
        if(stop)return;
        lobbySnapshot.clear();
        if(seatDenied(e)){
          stop=true;
          if(student){savePending(null);forgetSeat(code);}
          set(undefined);
          warn(student?"Seat unavailable. Rejoin the game.":"Room unavailable. Return to your classroom.");
          return;
        }
        connected(false);
        delay=Math.min(8000,1000 * 2 ** Math.min(failures++,3))+Math.random()*400;
        warn("Connection interrupted. Retrying automatically…");
      } finally {
        running = false;
        if (!stop && navigator.onLine) timer = setTimeout(poll, requested ? 0 : delay);
      }
    }
    refresh.current = poll;
    window.addEventListener("offline",offline);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    void poll();
    return () => {
      window.removeEventListener("offline",offline);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
      stop = true;
      activeRead?.abort();
      clearTimeout(timer);
    };
  }, [account, code, student, demo, studentDemo]);
  function resetDemo(
    count: number,
    teams: number,
    racing: boolean,
    arena: State["arena"] = s?.arena,
  ) {
    const engine = studentDemo ? Rehearsal.student(count, undefined, chosenHero.current,teams) : new Rehearsal(count, teams, racing, undefined, arena);
    // Preserve explicit automation while changing lobby options only. A fresh
    // run after results or restart returns to the manual default.
    if (s?.phase === "lobby") {
      if (studentDemo) engine.configureAutoNext(s.autoNext ? s.autoDelay ?? 8 : 0);
      else if (s.autoNext) engine.configureAutoNext(s.autoDelay ?? 8);
    }
    if(s?.presentation) engine.play(s.presentation);
    if(!s?.bingo&&!arena&&!racing&&s?.challenge)engine.play(s.challenge);
    if(simulation.current?.linked&&s?.bingo)engine.reserve();
    simulation.current = engine;
    engine.save();
    gate.current=null;raceReviewShown.current=null;racePresentationGate.current=null;review.current=null;setCeremony(null);studentSeen.current=null;setStudentAutoWait(null);setStudentCanContinue(false);acceptState(engine.read());
  }
  async function act(
    answer?: string[],
    op = "advance",
    count = 0,
    power?: Power,
  ) {
    if (
      op === "skip" &&
      !confirm(
        "Skip this question? Its answers and points will be removed from this session.",
      )
    )
      return;
    if(s?.host && op==="advance" && (racePresentationPending(s)||holdAdvance(gate.current,stateCeremonyKey(s))||autoTickInFlight.current))return;
    if (demo) {
      if(follower.current){
        if(answer&&s&&online)follower.current.submit(s.idx,answer);
        return;
      }
      const engine = simulation.current;
      if (!engine || !s) return;
      const current = engine.read();
      // A delayed click from the old render cannot advance the next round.
      if (current.phase !== s.phase || current.idx !== s.idx) return;
      if (op === "auto_settings") {
        if (engine.configureAutoNext(count)) {
          // Changing the delay or enabling Auto Next never consumes reading
          // time from an earlier manual view or a different display interval.
          if (current.phase === "reveal") review.current = null;
          refresh.current();
        }
        return;
      }
      if (studentDemo) {
        if (answer) engine.submitStudent(s.idx, answer);
        else if (op === "advance") engine.studentAdvance();
        else if (op === "pause" || op === "resume") engine.play(op);
        else if (op === "power" && power) engine.play(power);
        if(s.bingo)engine.save();
        refresh.current();
        return;
      }
      if (op === "arena") {
        resetDemo(s.board.length, 0, false, count === 2 ? "boss" : "tug");
        return;
      }
      if (op === "racing" || op === "teams") {
        resetDemo(
          s.board.length,
          op === "teams" ? count : (s.teamCount ?? 0),
          op === "racing" ? !!count : !!s.racing,
          null,
        );
        return;
      }
      engine.play(op==="challenge"?challenges[count]:op === "presentation" ? modes[count-1] : op === "power" && power ? power : op);
      engine.save();
      refresh.current();
      return;
    }
    if (!s || manualInFlight.current || pending || (answer && (s.paused || queued))) return;
    manualInFlight.current = true;
    busy(true);
    warn("");
    const data = {
      idx: s.idx,
      phase: s.phase,
      answer,
      count,
      power,
      countdown: true,
      presentation:s.presentation,
    };
    try {
      if (answer) {
        queue(true);
        savePending(JSON.stringify({ ...data, seat: s.mine }));
      }
      const result=await roomRpc<unknown>(answer ? "answer" : op, { ...args(), ...data }, AbortSignal.timeout(8000));
      if(op==="add_time"&&result!==true)warn("Time was not added; this round already changed or is closed.");
      if (answer) savePending(null);
      refresh.current();
    } catch (e) {
      warn((e as Error).message);
      if(answer){connected(false);refresh.current();}
    } finally {
      manualInFlight.current = false;
      busy(false);
    }
  }
  const shortCode=useRoomShortCode(code,!!s?.host&&!student&&!demo);
  if (!s)
    return (
      <main className="desk">
        <p>{error || "Connecting…"}</p>
        {demo?<a href="/demos">Demos</a>:student ? <a href="/join">Rejoin</a> : <a href="/classroom">My Classroom</a>}
      </main>
    );
  const list = rank(s.board, "score"),
    mine = list.find((p) => s.mine === p.id),
    q = s.q,
    done = s.phase === "finished",
    open = s.phase === "open",
    lobby = s.phase === "lobby";
  const bingoBoard:BingoBoardOptions|undefined=s.bingo&&s.host&&!student&&["reveal","finished"].includes(s.phase)
    ?{revision:s.phase+":"+s.idx, ...(demo?{localSignal:s.bingo.signal??{letters:[],near:0},localSpotlight:s.bingo.spotlight??null}:{code})}
    :undefined;
  const racePending=racePresentationPending(s);
  const racePlayback=racePresentationGate.current;
  const reviewRound=s.host&&!student&&s.phase==="reveal"&&!racePending;
  const waitForReview=reviewRound&&s.autoNext?reviewWait(review.current,stateReviewKey(s),s.autoDelay,performance.now()):0;
  const teamCount = s.teamCount ?? 0;
  const needsPlayers = list.length < teamCount;
  const index = mine ? list.indexOf(mine) : 0;
  const up = mine ? rank(s.board, "previous").indexOf(mine) - index : 0;
  const voted = list.filter((p) => p.answered).length;
  const counts = new Map<string, number>();
  for (const p of list)
    for (const v of p.last?.value || [])
      counts.set(v, (counts.get(v) || 0) + 1);
  const hostContext=s.host&&!student?<span className="host-room-context">{demo?"Demo · no grades saved":"Room "+(shortCode||code)}{teamCount>0?" · "+teamCount+" teams":""}</span>:null;
  const stageTools=s.host && !student && !done && !s.countdown && (
        <div className="line stage-tools">
          {open && (
            <>
              <button
                disabled={pending || (!s.paused && left <= 0)}
                onClick={() => act(undefined, s.paused ? "resume" : "pause")}
              >
                {s.paused ? "Resume" : "Pause"}
              </button>
              {!demo&&typeof s.extraTimeUsed==="boolean"&&<button type="button" disabled={pending||!online||s.paused||left<=0||s.extraTimeUsed} onClick={()=>void act(undefined,"add_time")}>{s.extraTimeUsed?"Time added":"+10s · Add Time"}</button>}
              <button disabled={pending} onClick={() => act(undefined, "skip")}>
                Skip
              </button>
            </>
          )}
          <button
            className="primary"
            disabled={
              pending || !online || !list.length || s.paused || (lobby && needsPlayers) || racePending || holdAdvance(gate.current,stateCeremonyKey(s))
            }
            onClick={() => {
              // Rehearsals remain lightweight and can still use manual fullscreen.
              if(lobby&&s.host&&!student&&!demo)requestHostFullscreen();
              void act();
            }}
          >
            {lobby
              ? "Start game"
              : open
                ? "Reveal answers"
                : demo&&s.bingo&&s.idx===s.total-1&&!s.bingo.winners.length
                  ? "Continue Bingo overtime"
                : s.idx === s.total - 1
                  ? "Show podium"
                  : "Next question"}{" "}
            →
          </button>
        </div>
      );
  const modeResults=<>
{s.arena && !s.countdown && !lobby && (!open || s.host) && (
        <ArenaStage s={s} settled={reviewRound&&cinematic}/>
      )}
      {!s.arena && teamCount > 0 && !open && !lobby && (
        <Battle
          count={teamCount}
          players={s.board}
          phase={s.phase}
          mine={s.mine}
        />
      )}
  </>;
  return (
    <main
      className={
        "desk stack show-room" +
        (done&&s.bingo?" bingo-results":"") +
        (studentDemo?" student-demo":"") +
        (s.host&&!student?" host-room":"") +
        (wide||projectorFallback ? " projector" : "") +
        (racePending?" race-focus-pending":"")+
        (reviewRound?" round-review":"")+
        (!reviewRound&&s.host && !lobby && (!open || (s.racing && !s.countdown))
          ? " results-stage"
          : "")
      }
    >
      {following&&<p role="status">{online?"Player 1 · Host controls the rounds":"Reconnecting to the host tab…"}</p>}
      {s.bingo&&!demo&&<BingoStage demo={demo} roomCode={code} sound={audio.enabled} s={s} busy={pending||!online} send={op=>void act(undefined,op)}/>}

      {studentDemo?<StudentDemoToolbar bingo={!!s.bingo} title={s.title} team={mine&&teamCount>0?<TeamLabel team={mine.team}/>:undefined} auto={!!s.autoNext} paused={!!s.paused} showAuto={!following&&!done} showPause={!following&&open} pauseDisabled={!s.paused&&left<=0}
        changeAuto={()=>void act(undefined,"auto_settings",s.autoNext?0:8)} changePause={()=>void act(undefined,s.paused?"resume":"pause")}
        restart={!following&&!lobby&&!done?()=>resetDemo(list.length,teamCount,!!s.racing):undefined} audio={audio}
        phase={done||s.paused?"off":lobby||s.countdown?"lobby":open?s.roundBonus==="final"?"final":"question":"board"}
        urgency={open&&!s.countdown&&!s.paused?Math.max(0,1-left/10000):0}/>:s.host&&!student?<HostRoomToolbar
        bingo={!!s.bingo} title={s.title} homeHref={demo?"/demos":"/classroom"} homeLabel={demo?"Demos":"Teacher desk"}
        autoNext={!done&&typeof s.autoNext==="boolean"?<HostAutoNextNav demo={demo} enabled={s.autoNext} delay={s.autoDelay??8} disabled={pending||!online}
            onChange={seconds=>void act(undefined,"auto_settings",seconds)}
            status={!s.autoNext?"Manual host controls remain the default.":s.paused?"Auto Next paused with the timer.":lobby?"Start game manually. Auto Next works once questions begin.":s.countdown?"Waiting for countdown.":open?"Reveal after all joined players answer or time expires.":"Results reading time: "+(Number.isFinite(waitForReview)?Math.max(Math.ceil(waitForReview/1000),s.autoWait??0)+"s":"after leaderboard presentation")+". You can switch to manual or advance now."}/>:undefined}
        cinematic={!done&&!s.racing&&s.presentation!=="quick"?cinematic:undefined} toggleCinematic={toggleCinematic}
        fullscreenLabel={wide?"Exit fullscreen":projectorFallback?"Exit projector":"Fullscreen"} toggleFullscreen={fullscreen}
        audio={audio} phase={done||s.paused?"off":lobby||s.countdown?"lobby":open?s.roundBonus==="final"?"final":"question":"board"} urgency={open&&!s.countdown&&!s.paused?Math.max(0,1-left/10000):0}
        restart={demo&&!lobby&&!done?()=>resetDemo(list.length,teamCount,!!s.racing):undefined} fullscreenNote={fullscreenNote||undefined}/>:<div className="line room-header">
        <a href={demo ? "/" : s.host ? "/classroom" : "/"}>
          ← {s.host && !demo ? "Teacher desk" : "Home"}
        </a>
        <b>{s.title}</b>
        <span className="gold">
          {demo ? "Demo · no grades saved" : "Room " + (shortCode||code)}
        </span>
        {teamCount > 0 && (
          <b>{mine ? <TeamLabel team={mine.team} /> : teamCount + " teams"}</b>
        )}
        <SoundToggle
          bingo={!!s.bingo}
          audio={audio}
          phase={done || s.paused ? "off" : lobby || s.countdown ? "lobby" : open ? s.roundBonus==="final"?"final":"question" : "board"}
          urgency={
            open && !s.countdown && !s.paused
              ? Math.max(0, 1 - left / 10000)
              : 0
          }
        />
        {demo && !lobby && !done && (
          <button onClick={() => resetDemo(list.length, teamCount, !!s.racing)}>
            Restart demo
          </button>
        )}

      </div>}
      {s.host&&!student&&(demo?<DemoTV state={s}/>:<RoomShare key={code} pin={code} lobby={lobby} shortCode={shortCode}/>)}
      {(!demo||s.bingo)&&<div className="line"><DataSaverToggle/></div>}
      {!demo&&!student&&<ConnectionPanel s={s} online={online}/>}
      {!demo && (lobby || !online) && <div className="line" role="status">
        <strong className={online?"text-teal-200":"gold"}>{online?"● Connected":"Reconnecting… Keep this tab open."}</strong>
        {!online && <button onClick={()=>refresh.current()}>Retry now</button>}
      </div>}
      {error && online && <p role="alert">{error}</p>}
      {reviewRound&&<div className="round-review-banner"><div><small>ROUND {s.idx+1} · REVIEW RESULTS</small><h2>Review before continuing</h2><p>See the question, answer breakdown and updated leaderboard below.</p></div><strong>{s.autoNext?(Number.isFinite(waitForReview)?"Auto Next in "+Math.max(Math.ceil(waitForReview/1000),s.autoWait??0)+"s":"Auto Next waits for the review"):"Manual · Next when ready"}</strong>{racePlayback?.complete&&racePresentationKey(s)&&<button type="button" disabled={pending||!online||autoTickInFlight.current} onClick={replayRace}>Replay race</button>}{!ceremony&&stateCeremonyKey(s)&&<button type="button" disabled={pending||!online||autoTickInFlight.current} onClick={replayCeremony}>{s.arena==="tug"?"Show Tug of War":s.arena==="boss"?"Show Boss Battle standings":"Show leaderboard focus"}</button>}</div>}
      {!reviewRound&&stageTools}
      {!reviewRound&&!studentDemo&&modeResults}
      {!studentDemo&&s.racing&&s.phase==="reveal"&&<div className="race-reveal-track"><Circuit key={s.idx+":"+(racePlayback?.cycle??0)} s={s} list={list} presentationActive={racePlayback?racePending:undefined} presentationSettled={racePlayback?.settled} onPresentationComplete={racePlayback?()=>settleRace(racePlayback.key,racePlayback.cycle):undefined} onReturn={racePlayback?()=>completeRacePresentation(racePlayback.key,racePlayback.cycle):undefined}/></div>}
      {!lobby&&!s.countdown&&active(s.challenge)&&<ChallengePanel s={s}/>}
      {s.countdown ? (
        s.presentation ? <Intro s={s}/> : <div className="count-in center sheet" role="status"><p>Get ready</p><strong key={Math.ceil(s.countdown / 1000)}>{Math.ceil(s.countdown / 1000)}</strong></div>
      ) : lobby ? (
        <section className="sheet stack center">
          {hostContext}
          {demo&&s.bingo&&!following&&<div className="line seat-count" role="group" aria-label="Bingo cards">
            {[0,2].map(n=><button key={n} aria-pressed={teamCount===n} onClick={()=>resetDemo(list.length,n,false)}>{n?"Two teams":"Individual"}</button>)}
            {!student&&<button onClick={()=>{if(simulation.current&&!openPlayer(simulation.current))warn("Allow session storage to connect a Player tab.")}}>Open Player tab</button>}
            {!student&&<p>{simulation.current?.linked?"Player 1 reserved · Start here, answer in the Player tab.":"Optional · Open a Player tab in this browser before starting, or simulate all players."}</p>}
          </div>}
          {demo&&s.bingo&&<p>{teamCount?"At least half of your team must answer correctly for one shared draw.":"Correct answers earn draws. Complete a row, column or diagonal."} No coins or grades.</p>}
          {following?<h2>Waiting for the host to start</h2>:studentDemo ? (
            <>
              <h2>Play as Student</h2>
              <p>{s.title==="Learning games" ? "Play Speed Hunt, Mystery Word, Word Scramble and Memory Match." : "Five scripture questions."} You choose and submit your own answers, competing with simulated heroes. No account or real grades.</p>
              <div className="line seat-count" role="group" aria-label="Number of simulated opponents">
                {[10,30].map(n=><button key={n} aria-pressed={list.length===n+1} onClick={()=>resetDemo(n+1,teamCount,!!s.racing)}>{n} opponents</button>)}
              </div>
              {mine && <StudentDemoHero look={mine.look} picked={studentHeroPicked} onChoose={look=>{const engine=simulation.current;if(engine?.chooseStudentHero(look)){chosenHero.current=look;setStudentHeroPicked(!!look);if(s.bingo)engine.save();refresh.current();}}}/>}
              <p>30 seconds per question. Auto Next shows your results first; switch it off for unlimited review.</p>
              <button className="primary" onClick={()=>void act()}>Start playing →</button>
            </>
          ) : demo ? (
            <>
              <h2>Rehearse a live game</h2>
              <div className="line justify-center">
                <a href="/demo/creator">Smart quiz creator →</a>
                <a href="/demo/classes">Student cards →</a>
                <a href="/demo/analytics">Class analytics →</a>
              </div>
              <p>
                {s.title==="Learning games" ? "Four learning games with simulated students." : "Five randomized scripture questions with simulated students."} Choose your class size,
                then start.
              </p>
              <div className="line seat-count">
                {[30, 40, 50].map((n) => (
                  <button
                    key={n}
                    aria-pressed={list.length === n}
                    onClick={() => resetDemo(n, teamCount, !!s.racing)}
                  >
                    {n} players
                  </button>
                ))}
              </div>
            </>
          ) : s.host ? null : (
            <div className="join-sign">
              <div>
                <h2>Join at {location.host}/join</h2>
                <h1>{code}</h1>
              </div>
            </div>
          )}
          <p>
            {demo ? list.length+" ready" : list.length ? list.length+" joined" : "Waiting for players"} · {s.total} questions
            {s.guest&&<><br/>Guest room · no student ID, class PIN, or gradebook credit.</>}
          </p>
          {demo&&!following&&(s.host||studentDemo)&&<DemoPlayStyles student={studentDemo}/>}
          {!demo && s.host && !s.bingo && (
            <div className="team-options">
              <strong>Play style</strong>
              <div className="line" role="group" aria-label="Play style">
                {["Classic", "Racing Mode", "Boss Battle", "Tug of War"].map(
                  (mode, n) => (
                    <button
                      key={mode}
                      disabled={pending}
                      aria-pressed={
                        (s.arena === "boss"
                          ? 2
                          : s.arena === "tug"
                            ? 3
                            : Number(!!s.racing)) === n
                      }
                      onClick={() =>
                        act(undefined, n > 1 ? "arena" : "racing", n)
                      }
                    >
                      {mode}
                    </button>
                  ),
                )}
              </div>
              <p>
                {s.arena
                  ? "Battle results are separate from individual scores and grades."
                  : s.racing
                    ? "Race after each reveal. Power-ups change game points. Grades still use accuracy."
                    : active(s.challenge)?"Challenge rules change points only. Grades still use accuracy.":"Standard scoring without power-ups."}
              </p>
            </div>
          )}
          {s.racing && (
            <p className="gold">
              Double points · Streak shield · Remove two wrong options
              <br />
              Once each per game, one per question.
            </p>
          )}
          {!(demo&&s.bingo)&&!s.racing&&!s.arena&&s.challenge&&<ChallengePanel s={s} busy={pending} choose={n=>void act(undefined,"challenge",n)}/>}
          {!studentDemo&&s.presentation&&<LobbyShow s={s} busy={pending} send={(op,count)=>void act(undefined,op,count)}/>}
          {s.arena && <ArenaStage s={s} />}
          {s.host && !s.arena && !s.bingo && (
            <div className="team-options">
              <strong>Game mode</strong>
              <div className="line" role="group" aria-label="Game mode">
                {[0, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    disabled={pending}
                    aria-pressed={teamCount === n}
                    onClick={() => act(undefined, "teams", n)}
                  >
                    {n ? n + " teams" : "Individual"}
                  </button>
                ))}
              </div>
              <p>
                {needsPlayers
                  ? "Waiting for " +
                    (teamCount - list.length) +
                    " more to start."
                  : teamCount
                    ? "Teams lock at start. Grades and XP stay individual."
                    : "Choose teams for Team Battle."}
              </p>
            </div>
          )}
          {s.arena === "tug" && needsPlayers && (
            <p>At least two players are needed.</p>
          )}
          {!s.arena && teamCount > 0 && (
            <Battle
              count={teamCount}
              players={s.board}
              phase={s.phase}
              mine={s.mine}
            />
          )}
          {mine && s.profile && (
            <>
              <Progress profile={s.profile} />
              {mine.look.personalSnapshot?<p className="text-sm">Hero selected for this quiz. Change your Main Hero in the Hero Vault for future games.</p>:<button onClick={() => edit(!editing)}>
                {editing ? "Close studio" : "Customize hero"}
              </button>}
              {editing && !mine.look.personalSnapshot && (
                <Studio
                  initial={mine.look}
                  profile={s.profile}
                  allowPurchases={!student||!linkedSeat(code,account)}
                  save={async (look, purchase) => {
                    await roomRpc("equip", { ...args(), look, purchase });
                    edit(false);
                    refresh.current();
                  }}
                />
              )}
            </>
          )}
          {demo&&s.bingo&&<BingoStage demo sound={audio.enabled} s={s} send={()=>{}}/>}
          {mine && !editing && (
            <div className="picker-stage">
              <LobbyHero {...mine.look} />
            </div>
          )}
          <div className="seat-grid">
            {list.map((p) => (
              <div key={p.id}>
                {s.presentation?<Signal p={p}/>:<><LobbyAvatar {...p.look} size={52}/>{p.name}</>}
                <small>
                  <TeamLabel team={p.team} />
                </small>
              </div>
            ))}
          </div>
        </section>
      ) : done ? (
        <>
        <section
          className={"sheet center stack" + (s.racing ? " victory" : "")}
        >
          {hostContext}
          <h1>
            {s.bingo ? "Points podium" : s.racing
              ? "Grand Prix podium"
              : teamCount
                ? "Individual podium"
                : "Class champions"}
          </h1>
          {mine && !demo && <a href={"/student?code=" + code}>View my quiz history →</a>}
          {s.profile && <Progress profile={s.profile} />}
          <PodiumReveal players={list} personalWinnerId={studentDemo?s.mine:undefined} animate={(studentDemo||s.host&&!student)&&s.presentation!=="quick"} audio={audio}
            onStart={()=>setPodiumDone(false)} onComplete={()=>{stopEffects();setPodiumDone(true);}}/>
          {s.bingo&&podiumDone&&<>
            {s.host&&!student&&!demo?<BingoWinningReplay code={code} sound={audio.enabled} fallbackNames={s.bingo.winners}/>:
              mine&&s.bingo.seat?.won?(()=>{
                const seat=s.bingo!.seat!;
                const card=seat.cards.find(c=>spotlightLine({card:c,marked:seat.drawn})?.percent===100);
                const local:WinningCard[]=card?[{label:mine.name,hero:mine.look.characterId,card,marked:seat.drawn.filter(n=>card.includes(n)),coins:seat.bonusAwarded?s.bingo!.winnerBonus:0}]:[];
                return <BingoWinningReplay local={local} sound={audio.enabled}/>;
              })():null}
            {s.host&&!student&&!demo&&<BingoShareWinningCards code={code}/>}
          </>}
          {s.host&&podiumDone&&(!demo||s.presentation)&&<Awards s={s} play={play}/>}
          {s.host&&!student&&podiumDone&&!!s.gradedRounds?.length&&<ClassReview room={s} code={code} demo={demo} demoQuestions={demo?simulation.current?.questionsForReview():undefined}/>}
          {mine && (
            <h2>
              You finished #{index + 1} · {mine.score} points
            </h2>
          )}
          {demo && !following && (
            <button
              className="primary"
              onClick={() => resetDemo(list.length, teamCount, !!s.racing)}
            >
              Play demo again
            </button>
          )}
          {s.host && !demo && (
            <a href={"/classroom?report=" + code}>View results & awards →</a>
          )}
        </section>
        </>
      ) : (
        <section className={"sheet stack"+(reviewRound?" round-question":"")} aria-label={reviewRound?"Question results":undefined}>
          {hostContext}
          <div className="line qguide-anchor-row">
            <span className="qguide-label"><b>{s.bingoOvertime?"Bingo overtime · ungraded":s.idx + 1+" / "+s.total} · {q.kind}</b>
              {open&&<QuestionGuide key={s.idx+":"+q.kind} kind={q.kind} host={!student} timed/>}
            </span>
            <span>
              {voted} / {list.length} answered
            </span>
            {open && <b className="gold">{Math.ceil(left / 1000)}s</b>}
          </div>
          {s.paused && (
            <p className="freeze" role="status">
              Paused · Your timer is frozen
            </p>
          )}
          {queued && open && !mine?.answered && (
            <p role="status">Waiting for confirmation… Keep this tab open.</p>
          )}
          {s.racing && open && (
            <b className="gold">
              Grand Prix · Lap {s.idx + 1} of {s.total}
            </b>
          )}
          {studentDemo&&mine&&<div className="line student-demo-score"><span className="student-demo-score-hero" data-hero={mine.look.characterId}><CharacterAvatar {...mine.look} size={28}/><span>You · #{index+1}<small>{characterName(mine.look.characterId)}</small></span></span><b>{mine.score.toLocaleString()} points</b><span>{mine.streak} streak</span></div>}
          {open && <progress max={q.seconds * 1000+(s.roundExtraMs??0)} value={left} />}
          {open && (s.racing||active(s.challenge)) && graded(q) && (demo || mine) && left > 0 && (
            <PowerBar
              demo={demo&&!studentDemo}
              s={s}
              locked={
                !!(
                  pending ||
                  queued ||
                  s.paused ||
                  (demo ? s.board[0]?.answered : mine?.answered)
                )
              }
              use={(power) => act(undefined, "power", 0, power)}
            />
          )}
          {q.skipped ? (
            <h2>Question skipped · No points or grades</h2>
          ) : open && mine && !mine.answered && left > 0 ? (
            <Response
              key={[code, s.mine, s.idx, !!s.eliminated].join(":")}
              headerGuide
              draft={studentDemo?undefined:{ code, seat: s.mine, idx: s.idx }}
              q={
                s.eliminated
                  ? {
                      ...q,
                      options: q.options.filter(
                        (o) => !s.eliminated?.includes(o.id),
                      ),
                    }
                  : q
              }
              send={act} left={left} play={play}
              locked={pending || queued || s.paused || (following&&!online)}
            />
          ) : (
            <>
              <h2>{q.text}</h2>
              {q.image && (
                <Picture
                  src={q.image}
                  point={!open && q.kind === "Pin image" ? q.key : undefined}
                />
              )}
              {demo&&!studentDemo&&open&&q.kind==="Matching"&&q.bank?.length&&(
                <div className="show-note" aria-label="Match choices"><b>Match choices</b> · {q.bank.join(" · ")}</div>
              )}
              {demo&&!studentDemo&&open&&q.kind==="Type answer"&&<p className="show-note">Students type a short answer.</p>}
              {demo && !studentDemo && open && q.kind==="Word Scramble" && <p className="show-note">{q.bank?.join(" · ")}</p>}
              {demo && !studentDemo && open && q.kind==="Mystery Word" && <p className="show-note">{q.wordLength} letters · {q.wordHint}</p>}
              {demo && !studentDemo && open && q.kind==="Memory Match" && <p className="show-note">Match all {(q.bank?.length ?? 0)/2} pairs on your device.</p>}
              {["Word search","Speed Hunt"].includes(q.kind)&&q.grid&&<WordGrid speed={q.kind==="Speed Hunt"} board={q.grid} selected={open?[]:q.key} hint={q.wordHint}/>}
              {open && mine ? (
                <p role="status" className={mine.answered?"show-lock":undefined}>
                  {mine.answered ? "✓ Answer saved · Locked in" : "Time’s up"} · {studentDemo&&!following?"Waiting for simulated opponents":"Waiting for the host"}
                </p>
              ) : (
                <>
                  <div className="choices">
                    {q.options
                      .filter(
                        (o) => !demo || !open || !s.eliminated?.includes(o.id),
                      )
                      .map((o, i) => (
                        <div className="answer" key={o.id}>
                          {o.image && (
                            <img src={o.image} alt={"Choice " + (i + 1)} />
                          )}
                          {o.text}{" "}
                          {!open &&
                            (q.kind === "Matching"
                              ? " ↔ " + o.match
                              : q.kind === "Puzzle"
                                ? " · #" + (q.key.indexOf(o.id) + 1)
                                : q.key.includes(o.id)
                                  ? "✓"
                                  : "")}
                          {!open &&
                            s.host &&
                            !["Matching", "Puzzle"].includes(q.kind) && (
                              <div className="vote-bar">
                                <i
                                  style={{
                                    width:
                                      (100 * (counts.get(o.id) || 0)) /
                                        Math.max(1, voted) +
                                      "%",
                                  }}
                                />
                                <strong>
                                  {counts.get(o.id) || 0} votes ·{" "}
                                  {Math.round(
                                    (100 * (counts.get(o.id) || 0)) /
                                      Math.max(1, voted),
                                  )}
                                  %
                                </strong>
                              </div>
                            )}
                        </div>
                      ))}
                  </div>
                  {!open && (
                    <>
                      {["Type answer","Word search","Mystery Word","Word Scramble","Memory Match","Speed Hunt"].includes(q.kind) && (
                        <b>Accepted · {q.key.join(" / ")}</b>
                      )}
                      {q.note&&<p className="show-note"><b>Explanation</b> · {q.note}</p>}
                      {s.host && q.kind === "Word cloud" && (
                        <div className="line">
                          {[...counts].map(([v, n]) => (
                            <b
                              key={v}
                              style={{ fontSize: Math.min(46, 16 + n * 4) }}
                            >
                              {v} ×{n}
                            </b>
                          ))}
                        </div>
                      )}
                      {mine && (
                        <div className="center" ref={studentDemo?studentFeedback:undefined}>
                          <CharacterAvatar
                            {...mine.look}
                            size={108}
                            clip={
                              mine.last?.correct === false
                                ? "Sad"
                                : up > 0
                                  ? "Top move"
                                  : mine.last?.correct
                                    ? "Cheer"
                                    : "Idle"
                            }
                            loop={false}
                          />
                          <h2>
                            {!mine.last
                              ? "No answer"
                              : !graded(q)
                                ? "Response saved"
                                : mine.last.correct
                                  ? s.challenge === "survival" && mine.last.points === 0
                                    ? "Revived! Score again next round"
                                    : "Correct! +" + mine.last.points
                                  : mine.last.points>0?"Partial credit · +"+mine.last.points:"Try again next round"}
                          </h2>
                          {mine.last?.power === "shield" &&
                            mine.last.correct === false && (
                              <b>Shield saved your streak</b>
                            )}
                          <p>
                            {describe(q, mine.last?.value)} · #{index + 1}{" "}
                            {up > 0 && "↑ " + up} · {mine.score} points ·{" "}
                            {mine.streak} streak
                          </p>
                          {index > 0 && (
                            <p>
                              {list[index - 1].score - mine.score} points behind{" "}
                              {list[index - 1].name}
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
      {demo&&s.bingo&&!lobby&&<BingoStage demo sound={audio.enabled} s={s} send={()=>{}}/>}
      {studentDemo&&!lobby&&!open&&s.phase==="reveal"&&s.racing&&<div className="race-reveal-track"><Circuit key={"student:"+s.idx} s={s} list={list} onPresentationComplete={()=>{simulation.current?.settleStudentRace(s.idx);refresh.current();}}/></div>}
      {studentDemo&&!following&&s.phase==="reveal"&&<section className="sheet stack student-demo-results" aria-label="Continue after results">
        <p role="status">{!studentCanContinue?"Watch the race results first.":s.autoNext&&studentAutoWait!==null?"Auto Next in "+Math.ceil(studentAutoWait/1000)+"s":"Read your results, then continue."}</p>
        <button className="primary" disabled={!studentCanContinue} onClick={()=>void act()}>{demo&&s.bingo&&s.idx===s.total-1&&!s.bingo.winners.length?"Continue Bingo overtime":s.idx===s.total-1?"Show final results":"Continue to next question"} →</button>
      </section>}
      {studentDemo&&modeResults}
      {s.host && open && !s.countdown && s.racing && (
        <Circuit key={"grid" + s.idx} s={s} list={list} />
      )}
      {ceremony&&s.host&&!student&&s.phase==="reveal"&&ceremony.key===stateCeremonyKey(s)&&(ceremony.recap?<RoundShow key={ceremony.key} s={s} autoReviewSeconds={demo&&s.autoNext?s.autoDelay??8:undefined} next={()=>setCeremony(c=>c&&{...c,recap:false})}/>:s.arena==="tug"?<TugSceneFocus key={ceremony.key} s={{...s,board:ceremony.board}} autoReturn={!!s.autoNext&&!s.paused} onComplete={()=>completeCeremony(ceremony.key)}/>:<LeaderboardCeremony key={ceremony.key} bingo={bingoBoard} board={ceremony.board} round={ceremony.round} onRise={()=>void play("rise")} arenaScene={s.arena==="boss"?{...s,board:ceremony.board}:undefined} highlightOnly={s.arena==="boss"} autoReturn={!!s.autoNext&&!s.paused} onComplete={()=>completeCeremony(ceremony.key)}/>)}
      {!lobby && !open && (!s.racing || done || reviewRound || studentDemo) && (!done || !s.host || podiumDone) && (
        <Standings key={s.idx + "-" + s.phase} s={s} autoOverview={!cinematic} settled={reviewRound&&cinematic} bingo={ceremony?.key===stateCeremonyKey(s)?undefined:bingoBoard} />
      )}

      {reviewRound&&modeResults}
      {reviewRound&&stageTools}
    </main>
  );
}
