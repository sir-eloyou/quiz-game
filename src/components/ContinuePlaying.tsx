"use client";

import { useEffect, useState } from "react";
import { rpc, type State } from "@/classroom/model";
import {linkedRoomRpc} from "@/classroom/linkedRoom";
import {
  activeRoom,
  forgetSeat,
  seatDenied,
  seatToken,
  linkedSeat,
  rememberRoom,
} from "@/classroom/recovery";

export function ContinuePlaying({ account, roomCode }: { account: string; roomCode?: string }) {
  const [room, setRoom] = useState("");
  useEffect(() => {
    let version = 0;
    let active:AbortController|undefined;
    async function verify() {
      active?.abort();
      const request = ++version;
      setRoom("");
      const code = activeRoom(account);
      if (!code || (roomCode !== undefined && roomCode !== code) || document.hidden || !navigator.onLine) return;
      const link=linkedSeat(code,account)?.linkId;
      const token = link?null:seatToken(code, account);
      if (!token&&!link) return;
      const sameSeat=()=>link?linkedSeat(code,account)?.linkId===link:!linkedSeat(code,account)&&seatToken(code,account)===token;
      const controller=new AbortController();active=controller;
      const signal=controller.signal;
      const deadline=setTimeout(()=>controller.abort(),15000);
      try {
        const state=link?await linkedRoomRpc<State>("state",{code,linkId:link},signal):await rpc<State>("state",{code,token},signal);
        if (controller.signal.aborted || request !== version || !sameSeat()) return;
        if (!state.mine || !state.board.some((p) => p.id === state.mine))
          return;
        rememberRoom(code, account, state);
        if (state.phase !== "finished") setRoom(code);
      } catch (e) {
        if (
          !controller.signal.aborted && request === version &&
          seatDenied(e) &&
          sameSeat()
        )
          forgetSeat(code);
      }finally{clearTimeout(deadline);if(active===controller)active=undefined;}
    }
    void verify();
    window.addEventListener("online", verify);
    window.addEventListener("offline", verify);
    document.addEventListener("visibilitychange", verify);
    return () => {
      version++;active?.abort();
      window.removeEventListener("online", verify);
      window.removeEventListener("offline", verify);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [account, roomCode]);
  if (!room || (roomCode !== undefined && roomCode !== room)) return null;
  return (
    <aside className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-teal-300/40 bg-stage-800 p-4">
      <div className="mr-auto">
        <strong>Game in progress</strong>
        <p className="text-sm">Return to your seat in this tab.</p>
      </div>
      <a
        className="rounded-xl bg-teal-200 px-4 py-3 font-bold text-stage-950"
        href={"/room/" + room + "?student=1"}
      >
        Continue playing →
      </a>
      <button
        type="button"
        className="min-h-11 px-2 underline"
        onClick={() => {
          forgetSeat(room);
          setRoom("");
        }}
      >
        Forget seat
      </button>
    </aside>
  );
}
