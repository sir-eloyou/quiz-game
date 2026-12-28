"use client";
import {useEffect,useState,useRef} from "react";
import {db,type Row} from "@/classroom/model";
import {readTicket,demoChannel,spectatorRows,type SpectatorFeed} from "@/lib/spectator";
import {rankGains} from "@/lib/rankMovement";
import {RankRows} from "@/classroom/RankRows";
import {PodiumReveal,prewarmPodium} from "@/classroom/PodiumReveal";
import {useQuizSounds} from "@/lib/sounds";
import "@/classroom/style.css";
import "./tv.css";

const closed="This TV link is unavailable. Ask the host or a player for a new link.";
export default function Watch(){
  const [feed,set]=useState<SpectatorFeed>(),[notice,say]=useState("Connecting to the match…"),[full,toggle]=useState(false),[canFull,allow]=useState(false);
  const [generation,fresh]=useState(0),[scope,setScope]=useState("");
  useEffect(()=>{
    let timer=0,request:AbortController|undefined,active=true,serial=0,bus:BroadcastChannel|undefined,heartbeat=0,lastSeen=0;
    function stop(){clearTimeout(timer);clearInterval(heartbeat);request?.abort();bus?.close();bus=undefined;}
    const screen=()=>toggle(!!document.fullscreenElement);
    allow(!!document.fullscreenEnabled);screen();
    async function poll(run:number){
      clearTimeout(timer);request?.abort();
      if(!active||run!==serial||document.hidden)return;
      const ref=readTicket(location.hash);
      if(!ref||ref.kind==="demo")return;
      const current=request=new AbortController();
      let delay=3000;
      try{
        const {data,error}=await db().rpc(ref.kind==="room"?"quest_room_watch":ref.kind==="classic"?"quest_classic_watch":"quest_watch",{ticket_id:ref.ticket})
        .abortSignal(AbortSignal.any([current.signal,AbortSignal.timeout(8000)]));
        if(!active||run!==serial||current.signal.aborted)return;
        if(error)throw Error();
        if(!data){set(undefined);say(closed);return;}
        set(data as SpectatorFeed);say("");
        delay=data.phase==="finished"?3000:Math.max(600,Math.min(1300,data.left+70));
        if(!data.left||data.paused)delay=1600;
      }catch{
        if(!active||run!==serial||current.signal.aborted)return;
        set(undefined);say("Connection interrupted · Reconnecting…");
      }
      if(active&&run===serial)timer=window.setTimeout(()=>void poll(run),delay);
    }
    function connect(){
      stop();const run=++serial,ref=readTicket(location.hash);
      set(undefined);fresh(n=>n+1);
      if(!ref){setScope("");say(closed);return;}
      setScope(ref.kind);say("Connecting to the match…");
      if(ref.kind!=="demo"){void poll(run);return;}
      if(!("BroadcastChannel" in window)){say("This browser cannot open a local demo display.");return;}
      const local=bus=new BroadcastChannel(demoChannel(ref.ticket));
      lastSeen=Date.now();
      local.onmessage=e=>{
        if(!active||serial!==run)return;
        if(e.data?.type==="revoked"){stop();set(undefined);say(closed);return;}
        if(e.data?.type==="feed"&&e.data.feed){lastSeen=Date.now();set(e.data.feed);say("");}
      };
      local.postMessage({type:"request"});
      heartbeat=window.setInterval(()=>{
        if(Date.now()-lastSeen>4500){set(undefined);say("Waiting for the host demo in this browser…");}
        local.postMessage({type:"request"});
      },1100);
    }
    function visibility(){
      if(document.hidden){request?.abort();clearTimeout(timer);return;}
      const ref=readTicket(location.hash);
      if(ref?.kind==="demo"){bus?.postMessage({type:"request"});return;}
      set(undefined);say("Reconnecting…");void poll(serial);
    }
    const online=()=>{const ref=readTicket(location.hash);if(ref?.kind!=="demo")void poll(serial);};
    window.addEventListener("hashchange",connect);
    window.addEventListener("online",online);
    document.addEventListener("visibilitychange",visibility);
    document.addEventListener("fullscreenchange",screen);
    connect();
    return()=>{active=false;stop();window.removeEventListener("hashchange",connect);window.removeEventListener("online",online);document.removeEventListener("visibilitychange",visibility);document.removeEventListener("fullscreenchange",screen);};
  },[]);
  return <main className="quest-tv desk">
    <header className="tv-header"><b>✦ COVENANT QUEST</b><span>● {notice?"TV":feed?.phase==="finished"?"FINAL":"LIVE"} · SPECTATOR</span>
      {canFull&&<button type="button" onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{allow(false)}}}>{full?"Exit fullscreen":"Fullscreen"}</button>}
    </header>
    {notice&&<p role="status">{notice}</p>}
    {!feed&&notice===closed&&<a href="/">Back home</a>}
    {feed&&<Display key={generation} feed={feed} scope={scope}/>}
  </main>
}

function Display({feed,scope}:{feed:SpectatorFeed;scope:string}){
  const [limit,setLimit]=useState(5),[podiumReady,setPodiumReady]=useState(false);
  const audio=useQuizSounds();
  const rows=spectatorRows(feed),pointsKey=rows.map(p=>p.id+":"+p.score).join("|");
  const previous=useRef<{key:string;current:Row[];old:Row[]}>({key:pointsKey,current:rows,old:rows});
  if(previous.current.key!==pointsKey)previous.current={key:pointsKey,old:previous.current.current,current:rows};
  const before=previous.current.old,oldPositions=new Map(before.map((p,i)=>[p.id,i]));
  const priorScores=new Map(before.map(p=>[p.id,p.score]));
  const changed=rows.map(p=>({...p,previous:priorScores.get(p.id)??p.score}));
  const gains=rankGains(changed,before,p=>p.previous);
  const final=feed.phase==="finished";
  const format=(feed.phase==="waiting"?"Finding opponents":feed.phase==="ready"?"Players getting ready":feed.phase==="lobby"?"Players joining":feed.phase==="countdown"?"Starting in":feed.phase==="open"?feed.paused?"Paused":"Time left":feed.phase==="reveal"?"Scores released":final?"Final results":"Waiting for host");
  useEffect(()=>{if(final&&rows.length){prewarmPodium(rows);audio.preparePodium();}},[final,pointsKey]);
  useEffect(()=>{if(!final)setPodiumReady(false)},[final]);
  return <section className="tv-display">
    <div className="tv-kicker">{feed.mode} · Round {feed.round}/{feed.total}</div>
    <h1>{feed.title}</h1>
    <div className="tv-meter" role="progressbar" aria-label="Game progress" aria-valuenow={feed.round} aria-valuemin={0} aria-valuemax={Math.max(1,feed.total)}><i style={{width:Math.min(100,100*feed.round/Math.max(1,feed.total))+"%"}}/></div>
    <h2 className="tv-phase" aria-live="polite">{format}</h2>
    {["open","countdown","waiting","ready"].includes(feed.phase)&&<div className="tv-clock">{feed.paused?"Paused":feed.left>0?Math.ceil(feed.left/1000)+"s":"Waiting for host…"}</div>}
    {scope==="demo"&&<p className="tv-privacy">Synthetic rehearsal · this browser only</p>}
    {(scope==="room"||scope==="classic")&&<p className="tv-privacy">Read-only classroom display · anonymous player numbers · scores update after reveal</p>}
    {final&&rows.length>0&&<PodiumReveal players={rows} animate={true} audio={audio} onStart={()=>setPodiumReady(false)} onComplete={()=>setPodiumReady(true)}/>}
    {(!final||podiumReady||rows.length===0)&&<div className={feed.activity?.text?"tv-view-grid has-activity":"tv-view-grid"}>{feed.activity?.text&&<article className="tv-current-question"><span>{feed.activity.kind||"Current activity"}</span><h2>{feed.activity.text}</h2><small>Read-only · Play on your device</small></article>}<section className="sheet stack rank-standings tv-ranks" aria-label={final?"Final standings":"Leaderboard"}>
      <div className="line rank-heading"><h2>{final?"Final standings":"Leaderboard"}</h2><span className="tv-player-count">{rows.length} players</span>{[5,10,9999].map(n=><button type="button" key={n} aria-pressed={limit===n} onClick={()=>setLimit(n)}>{n===9999?"Everyone":"Top "+n}</button>)}</div>
      {rows.length?<RankRows rows={changed.slice(0,limit)} previous={oldPositions} gains={gains} winner={final} compact={limit===9999&&rows.length>5} settled={final} highlight={feed.phase==="reveal"}/>:<p>No players yet.</p>}
    </section></div>}
  </section>
}
