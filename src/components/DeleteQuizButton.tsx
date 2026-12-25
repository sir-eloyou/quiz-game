"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteQuizAction } from "@/app/quizzes/actions";

export function DeleteQuizButton({ quizId }: { quizId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    if (!window.confirm("Delete this quiz and all its questions? This cannot be undone.")) return;
    setPending(true);
    setError(null);
    const res = await deleteQuizAction(quizId);
    if (!res.ok) {
      setError(res.error ?? "Could not delete the quiz.");
      setPending(false);
      return;
    }
    router.refresh();
    setPending(false);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-2xl border-2 border-white/15 bg-white/5 px-4 py-2.5 font-display text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error ? <p className="text-xs font-bold text-[#ffb3bf]">{error}</p> : null}
    </div>
  );
}
