"use client";

import { useEffect, useState } from "react";
import { rpc, type State } from "@/classroom/model";
import {
  activeRoom,
  forgetSeat,
  seatDenied,
  seatToken,
  rememberRoom,
} from "@/classroom/recovery";

export function ContinuePlaying({ account }: { account: string }) {
  const [room, setRoom] = useState("");
  useEffect(() => {
    let version = 0;
    async function verify() {
      const request = ++version;
      setRoom("");
      const code = activeRoom(account);
      if (!code || document.hidden) return;
      const token = seatToken(code, account);
      if (!token) return;
      try {
        const state = await rpc<State>("state", { code, token });
        if (request !== version || token !== seatToken(code, account)) return;
        if (!state.mine || !state.board.some((p) => p.id === state.mine))
          return;
        rememberRoom(code, account, state);
        if (state.phase !== "finished") setRoom(code);
      } catch (e) {
        if (
          request === version &&
          seatDenied(e) &&
          token === seatToken(code, account)
        )
          forgetSeat(code);
      }
    }
    void verify();
    window.addEventListener("online", verify);
    document.addEventListener("visibilitychange", verify);
    return () => {
      version++;
      window.removeEventListener("online", verify);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [account]);
  if (!room) return null;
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
