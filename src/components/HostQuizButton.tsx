"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createGameAction } from "@/app/games/actions";

export function HostQuizButton({ quizId }: { quizId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    const res = await createGameAction(quizId);
    if (!res.ok) {
      setError(res.error);
      setPending(false);
      return;
    }
    router.push(`/games/${res.gameId}`);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-2xl bg-sun-400 px-4 py-2.5 font-display text-sm font-bold text-stage-900 shadow-[0_3px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-0.5 active:shadow-none disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Starting…" : "Host game"}
      </button>
      {error ? <p className="text-xs font-bold text-[#ffb3bf]">{error}</p> : null}
    </div>
  );
}