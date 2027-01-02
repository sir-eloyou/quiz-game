"use client";
import { useEffect, useId, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { db, type State } from "@/classroom/model";
import { isCharacterId } from "@/lib/characters";
import { demoTvAction } from "@/lib/tvAction";
import {tvShareUrl,TV_CODE,newDemoTvCode,registerDemoTv,unregisterDemoTv} from "@/lib/tvPair";
import "./share.css";

function Icon({ type }: { type: "tv" | "copy" | "invite" | "exit" }) {
  const paths = {
    tv: "M3 4h18v13H3z M8 21h8 M12 17v4",
    copy: "M8 8h12v13H8z M4 16H3V3h12v1",
    invite:
      "M9 15l6-6 M7 11l-2 2a4 4 0 0 0 6 6l2-2 M17 13l2-2a4 4 0 0 0-6-6l-2 2",
    exit: "M5 12h13m-6-6 6 6-6 6 M20 4v16",
  };
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[type]} />
    </svg>
  );
}
export function CopyButton({
  value,
  label,
  primary = false,
}: {
  value: string;
  label: string;
  primary?: boolean;
}) {
  const [status, set] = useState(""),
    timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <button
        type="button"
        className={"cq-share-action" + (primary ? " cq-bright" : "")}
        aria-label={
          label.startsWith("Live Game PIN") ? "Copy live game PIN" : label.startsWith("Live Game Code")?"Copy live game code":label
        }
        disabled={!value}
        onClick={async () => {
          clearTimeout(timer.current);
          try {
            await navigator.clipboard.writeText(value);
            set("Copied!");
            timer.current = window.setTimeout(() => set(""), 2200);
          } catch {
            set("Select and copy manually");
          }
        }}
      >
        <Icon type={primary ? "invite" : "copy"} />
        <span aria-live="polite">{status === "Copied!" ? status : label}</span>
      </button>
      {status && status !== "Copied!" && (
        <label className="cq-fallback">
          {status}
          <input
            aria-label={label}
            readOnly
            value={value}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </>
  );
}

function PromptOption({
  checked,
  disabled,
  change,
}: {
  checked: boolean;
  disabled: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <label className="cq-prompt">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => change(e.target.checked)}
      />
      Show current question text on TV. Check for private details first.
    </label>
  );
}
export function TVPanel({
  create,
  privateRoom = false,
}: {
  create: (enable: boolean, prompt: boolean) => Promise<string>;
  privateRoom?: boolean;
}) {
  const [prompt, setPrompt] = useState(false);
  const [url, show] = useState(""),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  async function change(enable: boolean) {
    lock(true);
    say("");
    try {
      const link = await create(enable, prompt);
      if (enable && !link) throw Error();
      show(link);
      say(enable ? "" : "Link disabled.");
    } catch {
      say("Could not confirm the change. Try again.");
    } finally {
      lock(false);
    }
  }
  return (
    <details className="cq-share tv-share">
      <summary className="cq-share-action cq-tv">
        <Icon type="tv" />
        Spectator TV · Share link & QR
      </summary>
      <div className="cq-box">
        <p>
          {privateRoom
            ? "Read-only · Player numbers, heroes and released scores. Link expires in 3 hours."
            : "Read-only · Nicknames, heroes and released scores. Link expires after the match."}
        </p>
        <PromptOption
          checked={prompt}
          disabled={busy || !!url}
          change={setPrompt}
        />
        {url && (
          <>
            {/\/tv\/(\d{6})$/.test(url)&&<p className="cq-tv-pair-code">TV code · <strong>{url.slice(-6)}</strong></p>}
            <QRCodeSVG
              value={url}
              size={176}
              marginSize={4}
              title="Scan to watch this match"
            />
            <input
              readOnly
              aria-label="Watch link"
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <div className="cq-actions">
              <CopyButton value={url} label="Copy TV link" primary />
              <a
                className="cq-share-action"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon type="exit" />
                Open TV ↗
              </a>
            </div>
          </>
        )}
        <div className="cq-actions">
          <button
            type="button"
            disabled={busy}
            className={"cq-share-action " + (url ? "cq-stop" : "cq-bright")}
            onClick={() => change(!url)}
          >
            {busy ? "Updating…" : url ? "Disable my link" : "Get TV link"}
          </button>
          {privateRoom && !url && (
            <button
              type="button"
              disabled={busy}
              className="cq-share-action"
              onClick={() => change(false)}
            >
              Disable any earlier TV link
            </button>
          )}
        </div>
        <span role="status">{message}</span>
      </div>
    </details>
  );
}

export function RoomShare({ pin, lobby, shortCode }: { pin: string; lobby: boolean; shortCode?:string }) {
  const [origin, set] = useState("");
  useEffect(() => set(location.origin), []);
  const displayCode=shortCode||pin;
  const invite = origin ? origin + "/join?code=" + pin : "";
  return (
    <div className="cq-share">
      {lobby && (
        <div
          className="cq-invite"
          role="region"
          aria-label="Live game invitation"
        >
          <div>
            <strong>Join as a player</strong>
            <div className="cq-actions">
              <CopyButton value={displayCode} label={(shortCode?"Live Game Code · ":"Live Game PIN · ") + displayCode} />
              {shortCode&&<small>Six-character game code</small>}
              <CopyButton value={invite} label="Copy invite link" primary />
            </div>
          </div>
          {invite && (
            <QRCodeSVG
              value={invite}
              size={124}
              marginSize={4}
              title="Scan to join this room"
            />
          )}
        </div>
      )}
      <TVPanel
        privateRoom
        create={async (enabled, display_question) => {
          const { data, error } = await db()
            .rpc("room_tv_link", { pin, enabled, display_question })
            .abortSignal(AbortSignal.timeout(8000));
          if (error) throw error;
          return enabled && data ? tvShareUrl("room",data,origin) : "";
        }}
      />
    </div>
  );
}

export function DemoTV({ state: s, compact=false }: { state: State; compact?:boolean }) {
  const [id, set] = useState("");
  const [prompt, setPrompt] = useState(!!s.bingo);
  const [menuOpen,setMenuOpen]=useState(false);
  const menuRef=useRef<HTMLDivElement>(null);
  const triggerRef=useRef<HTMLButtonElement>(null);
  const menuId=useId();
  useEffect(()=>{
    if(!menuOpen)return;
    const outside=(event:PointerEvent)=>{
      if(!menuRef.current?.contains(event.target as Node))setMenuOpen(false);
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){setMenuOpen(false);triggerRef.current?.focus();}
    };
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  },[menuOpen]);
  const bingo=!!s.bingo;
  const tvKey="cq.bingo.demo.tv";
  useEffect(()=>{
    if(!bingo)return;
    try{
      const prior=sessionStorage.getItem(tvKey);
      if(prior){const {ticket,show,until}=JSON.parse(prior);if(until>Date.now()&&TV_CODE.test(ticket)){setPrompt(show);set(ticket)}}
    }catch{}
  },[bingo]);
  const current = useRef(s);
  current.current = s;
  useEffect(() => {
    if (!id) return;
    const channel = new BroadcastChannel("cq.demo." + id);
    const send = () => {
      const s = current.current;
      channel.postMessage({
        prompt:
          prompt && !s.countdown && ["open", "reveal"].includes(s.phase)
            ? s.q?.text?.slice(0, 500)
            : undefined,
        action: demoTvAction(s),
        title: "Host demo · Simulated players",
        mode:s.bingo?"Scripture Bingo":
          s.arena === "boss"
            ? "Boss Battle"
            : s.arena === "tug"
              ? "Tug of War"
              : s.racing
                ? "Racing"
                : s.challenge && s.challenge !== "standard"
                  ? s.challenge
                  : s.teamCount
                    ? "Teams"
                    : "Classic",
        phase: s.paused ? "paused" : s.countdown ? "countdown" : s.phase,
        round: Math.max(0, s.idx + 1),
        total: s.total,
        left: s.phase === "open" ? s.countdown || s.left : 0,
        players: s.board.map((p, i) => ({
          name: "Player " + (i + 1),
          hero: isCharacterId(p.look.characterId) ? p.look.characterId : "fox",
          score: s.phase === "open" ? p.previous : p.score,
        })),
      });
    };
    channel.onmessage = ({ data }) => {
      if (data === "sync") send();
    };
    send();
    const timer = setInterval(send, 900);
    return () => {
      clearInterval(timer);
      if(!bingo)channel.postMessage(null);
      channel.close();
    };
  }, [id, prompt,bingo]);
  function openTv(){
    const key=TV_CODE.test(id)?id:newDemoTvCode();
    registerDemoTv(key,Date.now()+7200000);
    if(bingo)try{sessionStorage.setItem(tvKey,JSON.stringify({ticket:key,show:prompt,until:Date.now()+7200000}))}catch{}
    set(key);
    window.open("/tv/"+key,"_blank","noopener,noreferrer");
    setMenuOpen(false);
  }
  function stopTv(){
    unregisterDemoTv(id);
    if(bingo){
      try{sessionStorage.removeItem(tvKey)}catch{}
      const channel=new BroadcastChannel("cq.demo."+id);
      channel.postMessage(null);channel.close();
    }
    set("");setMenuOpen(false);
  }
  const actions=<>
    <PromptOption checked={prompt} disabled={!!id} change={setPrompt}/>
    <button className="cq-share-action cq-tv" type="button" onClick={openTv}>
      <Icon type="tv"/>{id?"Reopen demo TV":"Open demo TV"}
    </button>
    {id&&<button className="cq-share-action cq-stop" type="button" onClick={stopTv}>Stop demo TV</button>}
    <small>Same browser · Move the TV tab to a second screen.</small>
  </>;
  if(compact)return <div ref={menuRef} className="demo-tv-menu">
    <button ref={triggerRef} type="button" className="cq-share-action cq-tv demo-tv-trigger"
      aria-label="TV" aria-expanded={menuOpen} aria-controls={menuId} onClick={()=>setMenuOpen(v=>!v)}>
      <Icon type="tv"/><span>TV</span>
      <svg className="demo-tv-chevron" viewBox="0 0 16 16" width="16" height="16"
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m4 6 4 4 4-4"/>
      </svg>
    </button>
    {menuOpen&&<div id={menuId} className="demo-tv-popover" role="region" aria-label="TV settings">
      <strong>Demo TV</strong>{actions}
    </div>}
  </div>;
  return <div className="cq-share cq-actions">{actions}</div>;
}

export function PracticeDisplay({ score }: { score: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <div className="cq-share">
      <button
        type="button"
        className="cq-share-action cq-tv"
        onClick={() => ref.current?.showModal()}
      >
        <Icon type="tv" />
        Show results on this screen
      </button>
      <dialog ref={ref} className="cq-result" aria-label="Practice results">
        <p>Practice results</p>
        <strong>{score}</strong>
        <button
          className="cq-share-action"
          type="button"
          onClick={() => ref.current?.close()}
        >
          Close display
        </button>
      </dialog>
    </div>
  );
}
