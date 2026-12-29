"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/classroom/model";
import { Standings } from "../match/Standings";
import { TvGameAction } from "./TvGameAction";
import { MatchRaceBoard } from "../match/MatchRaceBoard";
import {useMatchSounds} from "../match/useMatchSounds";
import {useFindMatchMusic} from "../match/useFindMatchMusic";
import {useQuizSounds} from "@/lib/sounds";
import { matchRaceFrame,publicMatchRace,type MatchRaceHistory } from "@/lib/matchRace";
import {TvModeFinale,useTvFinaleSound} from "./TvModeFinale";
import type {TvFeed as Feed} from "@/lib/tvAction";
import "@/classroom/style.css";
import "./tv.css";
const closed =
  "This TV link is unavailable. Ask the person sharing for a new link.";
export default function Watch() {
  const [feed, set] = useState<Feed>(),
    [notice, say] = useState("Connecting to the match…"),
    [full, toggle] = useState(false),
    [canFull, allow] = useState(false);
  const [pendingFinale,setPendingFinale]=useState<Feed>(),[finale,setFinale]=useState<Feed>(),[bossCeremony,setBossCeremony]=useState(false);
  const priorFinale=useRef<{phase:string;mode:string}|null>(null);
  const finaleSound=useTvFinaleSound();
  const matchAudio=useQuizSounds({initialEnabled:false,persist:false,toggleCue:false});
  useMatchSounds(feed?.publicMatch?feed:undefined,true,matchAudio.play,!!notice,matchAudio.enabled);
  useFindMatchMusic(matchAudio.music,feed?.publicMatch?feed.phase:undefined,!!notice,true);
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
    let legacyRoom=false;
    let matchHistory:MatchRaceHistory|undefined,publicTug=false;
    function stopDemo() {
      demo?.close();
      demo = undefined;
    }
    async function poll() {
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) return;
      const group = location.hash.startsWith("#group:");
      const room = location.hash.startsWith("#room:");
      const local = location.hash.startsWith("#demo:");
      const ticket = location.hash.slice(1).replace(/^(group|room|demo):/, "");
      if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket)) {
        matchHistory=undefined;
        set(undefined);
        say(closed);
        return;
      }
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
        let result=await read(room?(legacyRoom?"room_watch":"room_watch_action"):group?"quest_group_watch":"quest_watch");
        // Rollout-safe: a server without the additive migration still displays
        // the same audited released standings. Never infer HP/hits from points.
        if(room&&!legacyRoom&&["PGRST202","42883"].includes(result.error?.code??"")){
          legacyRoom=true;
          result=await read("room_watch");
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
        if (room||matchHistory||publicTug) set(undefined);
        matchHistory=undefined;publicTug=false;
        say("Connection interrupted · Reconnecting…");
      }
      timer = window.setTimeout(poll, delay);
    }
    function change() {
      stopDemo();
      legacyRoom=false;matchHistory=undefined;publicTug=false;
      set(undefined);
      say("Connecting to the match…");
      void poll();
    }
    window.addEventListener("hashchange", change);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    document.addEventListener("fullscreenchange", screen);
    void poll();
    return () => {
      active = false;
      stopDemo();
      request?.abort();
      clearTimeout(timer);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
      document.removeEventListener("fullscreenchange", screen);
    };
  }, []);
  const final = feed?.phase === "finished";
  const scene=feed&&["Racing","Boss Battle","Tug of War"].includes(feed.mode);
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
    <>{label}{" "}{!final&&feed.phase!=="lobby"&&feed.phase!=="reveal"&&!notice&&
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
        <b>✦ COVENANT QUEST</b>
        {feed && (
          <h1>
            {feed.mode} ·{" "}
            {feed.phase === "lobby"
              ? "Lobby"
              : final
                ? "Final"
                : "Round " + feed.round + " / " + feed.total}
          </h1>
        )}
        <div className="tv-controls">
          <span>
            {notice
              ? "TV"
              : feed?.title === "Host demo · Simulated players"
                ? "Demo · Simulated"
                : final
                  ? "Final"
                  : "● Live"}
          </span>
          {feed && (
            <b>
              {feed.players.length}{" "}
              {feed.players.length === 1 ? "player" : "players"}
            </b>
          )}
          {feed?.publicMatch&&<button type="button" className="tv-finale-toggle" aria-pressed={matchAudio.music} onClick={matchAudio.toggleMusic}>♫ Game music {matchAudio.music?"on":"off"}</button>}
          {feed?.publicMatch&&<button type="button" className="tv-finale-toggle" aria-pressed={matchAudio.enabled} onClick={matchAudio.toggle}>Game effects {matchAudio.enabled?"on":"off"}</button>}
          {feed&&<button type="button" className="tv-finale-toggle" aria-pressed={finaleSound.enabled} onClick={finaleSound.toggle}>Finale sound {finaleSound.enabled?"on":"off"}</button>}
          {canFull && (
            <button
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
              {full ? "Exit fullscreen" : "Fullscreen"}
            </button>
          )}
        </div>
      </header>
      {notice && <p role="status">{notice}</p>}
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
              {scene&&<TvGameAction feed={feed} onBossCeremony={setBossCeremony}/>}
              <div className="tv-leaderboard">
                <Standings spectator podium={false} players={feed.players} phase={feed.phase} last={feed.round === feed.total}/>
              </div>
            </>}
          </div>
          {finale&&<TvModeFinale feed={finale} play={finaleSound.cue} onComplete={closeFinale}/>}
        </section>
      )}
    </main>
  );
}
