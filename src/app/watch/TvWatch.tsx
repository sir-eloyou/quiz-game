"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/classroom/model";
import {localDemoTv,TV_TICKET,type TvPair} from "@/lib/tvPair";
import { Standings } from "../match/Standings";
import { TvGameAction } from "./TvGameAction";
import { MatchRaceBoard } from "../match/MatchRaceBoard";
import {useMatchSounds} from "../match/useMatchSounds";
import {useFindMatchMusic} from "../match/useFindMatchMusic";
import {useQuizSounds} from "@/lib/sounds";
import { matchRaceFrame,publicMatchRace,type MatchRaceHistory } from "@/lib/matchRace";
import {TvModeFinale,useTvFinaleSound} from "./TvModeFinale";
import {BingoTvReplay} from "@/components/BingoWinningReplay";
import type {TvFeed as Feed} from "@/lib/tvAction";
import "@/classroom/style.css";
import "./tv.css";
const closed =
  "This TV link is unavailable. Ask the person sharing for a new link.";

type TvControlKind = "music" | "effects" | "finale" | "fullscreen";
function TvControlIcon({kind,pressed}:{kind:TvControlKind;pressed:boolean}){
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {kind==="music" ? <><path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="18" cy="16" rx="3" ry="3"/></> :
     kind==="effects" ? <><path d="M3 9h4l5-4v14l-5-4H3z"/>{pressed?<><path d="M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></>:<path d="m17 9 5 6m0-6-5 6"/>}</> :
     kind==="finale" ? <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/><path d="M4 3v4M2 5h4M20 17v4m-2-2h4"/></> :
     pressed ? <path d="M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6"/> : <path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>}
  </svg>;
}
function TvAudioButton({kind,label,name,enabled,onClick}:{kind:Exclude<TvControlKind,"fullscreen">;label:string;name:string;enabled:boolean;onClick:()=>void}){
  const accessible=name+" "+(enabled?"on":"off");
  return <button type="button" className="tv-control-button" aria-pressed={enabled} aria-label={accessible} title={accessible} onClick={onClick}>
    <TvControlIcon kind={kind} pressed={enabled}/><span className="tv-control-caption" aria-hidden="true">{label} <small>{enabled?"On":"Off"}</small></span>
  </button>;
}
export default function TvWatch({pairCode}:{pairCode?:string}) {
  const [feed, set] = useState<Feed>(),
    [notice, say] = useState("Connecting to the match…"),
    [full, toggle] = useState(false),
    [canFull, allow] = useState(false);
  const [watchScope,setWatchScope]=useState("");
  const retryRead = useRef<(() => void) | null>(null);
  const [pendingFinale,setPendingFinale]=useState<Feed>(),[finale,setFinale]=useState<Feed>(),[bossCeremony,setBossCeremony]=useState(false);
  const priorFinale=useRef<{phase:string;mode:string}|null>(null);
  const finaleSound=useTvFinaleSound();
  const matchAudio=useQuizSounds({initialEnabled:false,persist:false,toggleCue:false});
  useMatchSounds(feed,true,matchAudio.play,!!notice,matchAudio.enabled);
  useFindMatchMusic(matchAudio.music,feed?.phase,!!notice,true,feed?.mode==="Scripture Bingo");
  const closeFinale=useCallback(()=>setFinale(undefined),[]);
  useEffect(()=>{
    if(!feed){priorFinale.current=null;setPendingFinale(undefined);setFinale(undefined);setBossCeremony(false);return}
    const before=priorFinale.current;priorFinale.current={phase:feed.phase,mode:feed.mode};
    // Only an observed live-to-finished transition earns a ceremony. First
    // loads, expired/reconnected tickets and duplicate polls never replay.
    if(before&&before.phase!=="finished"&&feed.phase==="finished"&&before.mode===feed.mode)setPendingFinale(feed);
  },[feed]);
  useEffect(()=>{
    if(!pendingFinale||bossCeremony)return;
    // Boss outcome commits first; wait while its own approved cinema is active.
    const timer=setTimeout(()=>{setFinale(pendingFinale);setPendingFinale(undefined)},pendingFinale.mode==="Boss Battle"?150:0);
    return()=>clearTimeout(timer);
  },[pendingFinale,bossCeremony]);
  useEffect(() => {
    let timer = 0,
      request: AbortController | undefined,
      active = true;
    const screen = () => toggle(!!document.fullscreenElement);
    allow(!!document.fullscreenEnabled);
    let demo: BroadcastChannel | undefined;
    let legacyRoom=false,bingoWatch=true;
    let pairing:TvPair|null|undefined;
    let matchHistory:MatchRaceHistory|undefined,publicTug=false;
    function stopDemo() {
      demo?.close();
      demo = undefined;
    }
    async function poll() {
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) {
        // A link can be revoked while the projector tab is suspended.
        // Discard the previous frame until a fresh, authorized read succeeds.
        stopDemo();
        matchHistory=undefined;
        publicTug=false;
        set(undefined);
        say("Reconnecting to the match…");
        return;
      }
      if(pairCode && pairing===undefined){
        if(localDemoTv(pairCode)) pairing={kind:"demo",ticket:pairCode};
        else {
          try{
            const {data,error}=await db().rpc("cq_tv_pair_resolve",{p_code:pairCode})
              .abortSignal(AbortSignal.timeout(8000));
            if(!active)return;
            const kind=data?.kind, ticket=data?.ticket;
            pairing=!error&&["room","match","group"].includes(kind)&&typeof ticket==="string"&&TV_TICKET.test(ticket)
              ? {kind,ticket}:null;
          }catch{pairing=null;}
        }
      }
      if(pairCode&&!pairing){set(undefined);say(closed);return;}
      const group = pairCode ? pairing?.kind==="group" : location.hash.startsWith("#group:");
      const room = pairCode ? pairing?.kind==="room" : location.hash.startsWith("#room:");
      const local = pairCode ? pairing?.kind==="demo" : location.hash.startsWith("#demo:");
      const ticket = pairCode ? pairing!.ticket : location.hash.slice(1).replace(/^(group|room|demo):/, "");
      if (!(local&&pairCode ? /^\d{6}$/.test(ticket) : TV_TICKET.test(ticket))) {
        matchHistory=undefined;
        set(undefined);
        say(closed);
        return;
      }
      setWatchScope((local?"demo:":room?"room:":group?"group:":"")+ticket);
      if (local) {
        stopDemo();
        const channel = (demo = new BroadcastChannel("cq.demo." + ticket));
        function stale() {
          set(undefined);
          say("Waiting for the demo tab…");
        }
        timer = window.setTimeout(stale, 5000);
        channel.onmessage = ({ data }) => {
          if (!active || demo !== channel) return;
          if (data === "sync") return;
          clearTimeout(timer);
          set(data || undefined);
          say(data ? "" : closed);
          if (!data) {
            stopDemo();
            return;
          }
          timer = window.setTimeout(stale, 5000);
        };
        channel.postMessage("sync");
        return;
      }
      const current = (request = new AbortController());
      let delay = 3000;
      try {
        const read=(name:string)=>db().rpc(name,{ticket_id:ticket})
          .abortSignal(AbortSignal.any([current.signal,AbortSignal.timeout(8000)]));
        let result=await read(room?(legacyRoom?"room_watch":bingoWatch?"room_watch_bingo":"room_watch_action"):group?"quest_group_watch":"quest_watch");
        // Rollout-safe: a server without the additive migration still displays
        // the same audited released standings. Never infer HP/hits from points.
        if(room&&!legacyRoom&&bingoWatch&&["PGRST202","42883"].includes(result.error?.code??"")){
          bingoWatch=false;
          result=await read("room_watch_action");
          if(["PGRST202","42883"].includes(result.error?.code??"")){legacyRoom=true;result=await read("room_watch");}
        }
        const {data,error}=result;
        if (!active || current.signal.aborted) return;
        if (error) throw Error();
        if(!room&&data?.mode==="racing"&&Array.isArray(data.players)){
          publicTug=false;matchHistory=matchRaceFrame(matchHistory,data);set({...data,mode:"Racing",action:matchHistory.action,publicMatch:true});
        }else if(!room&&data?.mode==="tug"&&data.action?.kind==="tug"&&data.action.sides?.length===2){matchHistory=undefined;publicTug=true;set({...data,mode:"Tug of War",publicMatch:true});}
        else{matchHistory=undefined;publicTug=false;set(data?{...data,publicMatch:!room}:undefined);}
        say(data ? "" : closed);
        if (!data) return;
        delay =
          data.phase === "finished"
            ? 5000
            : Math.max(450, Math.min(1000, data.left + 70));
        if (!data.left && data.phase !== "finished") delay = 1800;
      } catch {
        if (!active || current.signal.aborted) return;
        set(undefined);
        matchHistory=undefined;publicTug=false;
        say("Connection interrupted · Reconnecting…");
      }
      timer = window.setTimeout(poll, delay);
    }
    function change() {
      stopDemo();
      legacyRoom=false;bingoWatch=true;matchHistory=undefined;publicTug=false;
      set(undefined);
      say("Connecting to the match…");
      void poll();
    }
    function offline() {
      if (location.hash.startsWith("#demo:") || pairing?.kind==="demo") return;
      request?.abort();
      clearTimeout(timer);
      matchHistory=undefined;
      publicTug=false;
      set(undefined);
      say("Connection interrupted · Reconnecting…");
    }
    retryRead.current = () => {
      say("Reconnecting to the match…");
      void poll();
    };
    window.addEventListener("hashchange", change);
    window.addEventListener("offline", offline);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    document.addEventListener("fullscreenchange", screen);
    void poll();
    return () => {
      active = false;
      retryRead.current = null;
      stopDemo();
      request?.abort();
      clearTimeout(timer);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
      document.removeEventListener("fullscreenchange", screen);
    };
  }, [pairCode]);
  const final = feed?.phase === "finished";
  const scene=feed&&["Racing","Boss Battle","Tug of War","Scripture Bingo"].includes(feed.mode);
  const label =
    feed &&
    (
      {
        lobby: feed.players.length ? "Waiting for host" : "Waiting for players",
        paused: "Paused",
        waiting: "Finding an opponent",
        ready: "Players getting ready",
        countdown: "Starting in",
        open: "Time left",
        reveal: "Scores updated",
        finished: "Final leaderboard",
      } as Record<string, string>
    )[feed.phase];
  const clock=feed&&(
    <>{label}{" "}{!final&&feed.phase!=="lobby"&&feed.phase!=="reveal"&&feed.phase!=="paused"&&!notice&&
      (feed.left?"· "+Math.ceil(feed.left/1000)+"s":feed.phase==="open"?"· Time up":"· Syncing…")}</>
  );
  // Only the host-authorized public prompt string is rendered, never choices
  // or answer data. The existing share preference remains authoritative.
  const question=feed?.prompt&&["open","reveal","paused"].includes(feed.phase)?feed.prompt:null;
  const progress=feed&&feed.phase!=="lobby"&&feed.total>0?(
    <div className="tv-meter" role="progressbar" aria-label="Question progress" aria-valuenow={Math.max(0,Math.min(feed.round,feed.total))} aria-valuemin={0} aria-valuemax={feed.total}>
      <i style={{width:100*Math.max(0,Math.min(feed.round,feed.total))/Math.max(1,feed.total)+"%"}}/>
    </div>
  ):null;
  return (
    <main className="quest-tv">
      <header>
        <div className="tv-brand" aria-label="Covenant Quest">
          <img src="/covenant-path.svg" width="48" height="48" alt=""/>
          <span>Covenant Quest<small>Explore. Learn. Become.</small></span>
        </div>
        <div className="tv-title">
          {feed && <h1>
            {feed.mode} <span aria-hidden="true">·</span>{" "}
            {feed.phase === "lobby" ? "Lobby" : final ? "Final" : "Round " + feed.round + " / " + feed.total}
          </h1>}
          <div className="tv-status">
            <span className="tv-live-label" data-demo={feed?.title==="Host demo · Simulated players"}>
              {notice ? "TV" : feed?.title === "Host demo · Simulated players" ? "Demo · Simulated" : final ? "Final" : "● Live"}
            </span>
            {feed && <b>{feed.players.length} {feed.players.length === 1 ? "player" : "players"}</b>}
          </div>
        </div>
        {(feed||canFull)&&<div className="tv-controls" role="group" aria-label="Spectator controls">
          {feed&&<TvAudioButton kind="music" label="Music" name="Game music" enabled={matchAudio.music} onClick={matchAudio.toggleMusic}/>}
          {feed&&<TvAudioButton kind="effects" label="Effects" name="Game effects" enabled={matchAudio.enabled} onClick={matchAudio.toggle}/>}
          {feed&&<TvAudioButton kind="finale" label="Finale" name="Finale sound" enabled={finaleSound.enabled} onClick={finaleSound.toggle}/>}
          {canFull && (
            <button
              type="button"
              className="tv-control-button tv-fullscreen"
              aria-label={full?"Exit fullscreen":"Fullscreen"}
              title={full?"Exit fullscreen":"Fullscreen"}
              aria-pressed={full}
              onClick={async () => {
                try {
                  if (document.fullscreenElement)
                    await document.exitFullscreen();
                  else await document.documentElement.requestFullscreen();
                } catch {
                  allow(false);
                }
              }}
            >
              <TvControlIcon kind="fullscreen" pressed={full}/>
              <span className="tv-control-caption" aria-hidden="true">{full?"Exit":"Full screen"}</span>
            </button>
          )}
        </div>}
      </header>
      {notice && <div className="tv-notice"><p role="status">{notice}</p>
      {notice.startsWith("Connection interrupted") && (
        <button type="button" className="tv-control-button" onClick={() => retryRead.current?.()}>
          Retry now
        </button>
      )}
      </div>}
      {!feed && notice === closed && <a href="/">Back home</a>}
      {feed && (
        <section className="tv-panel" data-action={!!scene}>
          {feed.title &&
            !["Host demo · Simulated players", "Live game"].includes(
              feed.title,
            ) && <h2>{feed.title}</h2>}
          {question?(
            <section className="tv-question-card" aria-label="Current question" data-phase={feed.phase}>
              <div className="tv-question-top">
                <div className="tv-question-index"><div><small>{feed.phase==="reveal"?"ROUND REVEALED":"CURRENT QUESTION"}</small><strong>{feed.total>0?"Question "+feed.round+" of "+feed.total:"Question"}</strong></div></div>
                <div className="tv-clock" role="status">{clock}</div>
              </div>
              <p className="tv-question-text" tabIndex={0}>{question}</p>
              {progress}
            </section>
          ):<>{progress}<div className="tv-clock" role="status">{clock}</div></>}
          <div className={"tv-stage-grid"+(scene?" tv-stage-action":"")}>
            {feed.mode==="Racing"&&feed.action?.kind==="race"&&publicMatchRace(feed.action)?<MatchRaceBoard frame={feed} action={feed.action} spectator/>:<>
              {scene&&<TvGameAction feed={feed} scope={watchScope} onBossCeremony={setBossCeremony}/>}
              <div className="tv-leaderboard">
                <Standings spectator podium={false} players={feed.players} phase={feed.phase} last={feed.round === feed.total}/>
              </div>
            </>}
          </div>
          {finale&&<TvModeFinale feed={finale} play={finaleSound.cue} onComplete={closeFinale}/>}
          {final&&feed.mode==="Scripture Bingo"&&!finale&&!pendingFinale&&<BingoTvReplay sound={finaleSound.enabled}/>}
        </section>
      )}
    </main>
  );
}
