"use client";

import { useEffect, useState } from "react";

export function Confirmed({ attempt, next }: { attempt: string; next: string }) {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!window.BroadcastChannel) {
      window.location.replace(next);
      return;
    }
    // Only close after the specific tab that requested this link replies.
    // Auth cookies are already shared. No session data crosses the channel.
    const channel = new BroadcastChannel("quiz-login-" + attempt);
    const fallback = window.setTimeout(() => {
      channel.close();
      window.location.replace(next);
    }, 1800);
    channel.onmessage = ({ data }) => {
      if (data !== "continuing") return;
      window.clearTimeout(fallback);
      channel.close();
      setBlocked(true);
      window.close();
    };
    channel.postMessage("confirmed");
    return () => {
      window.clearTimeout(fallback);
      channel.close();
    };
  }, [attempt, next]);

  return (
    <main className="mx-auto max-w-md px-5 pt-20 text-center text-white">
      <h1 className="font-display text-3xl font-bold">You’re signed in</h1>
      <p role="status" className="mt-3 text-white/80">
        {blocked
          ? "Your original quiz tab is ready. You can close this tab now."
          : "Returning to your quiz…"}
      </p>
      <a href={next} className="mt-5 inline-block font-bold text-sun-400 underline">
        Continue in this tab
      </a>
    </main>
  );
}
