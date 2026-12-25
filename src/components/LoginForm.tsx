"use client";

import { useActionState, useEffect } from "react";
import { sendMagicLinkAction, type MagicLinkState } from "@/app/login/actions";

const initialState: MagicLinkState = { status: "idle", message: "" };

export function LoginForm({ next, initialError }: { next: string; initialError: string | null }) {
  const startState: MagicLinkState = {
    ...initialState,
    status: initialError ? "error" : "idle",
    message: initialError ?? "",
  };
  const [state, formAction, pending] = useActionState(sendMagicLinkAction, startState);

  useEffect(() => {
    if (!state.attempt || !window.BroadcastChannel) return;
    const channel = new BroadcastChannel("quiz-login-" + state.attempt);
    channel.onmessage = ({ data }) => {
      if (data !== "confirmed") return;
      channel.postMessage("continuing");
      channel.close();
      window.focus();
      window.location.replace(next);
    };
    return () => channel.close();
  }, [state.attempt, next]);

  if (state.status === "sent") {
    return (
      <div className="mt-6 rounded-2xl border border-answer-green/40 bg-answer-green/15 p-5 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-answer-green/30 text-2xl">
          ✉️
        </div>
        <p className="font-display text-xl font-semibold text-white">Check your email</p>
        <p className="mt-1 text-sm text-white/75">
          We sent a sign-in link to <span className="font-bold text-white">{state.email}</span>. Leave this tab open and open the link in the same browser to continue here automatically.
        </p>
        <p className="mt-3 text-xs text-white/50">The link works once and expires soon. Check spam if you do not see it.</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-6 space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold text-white/80">Email address</span>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
          defaultValue={state.email ?? ""}
          placeholder="you@example.com"
          className="w-full rounded-2xl border-2 border-white/10 bg-stage-900/70 px-4 py-3.5 text-base text-white placeholder-white/35 outline-none transition focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
        />
      </label>

      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-xl border border-answer-red/40 bg-answer-red/15 px-4 py-3 text-sm text-white">
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-2xl bg-sun-400 px-5 py-3.5 font-display text-lg font-bold text-stage-900 shadow-[0_5px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Sending link…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
